'use client';

import { useEffect, useState } from 'react';
import AccountSettingsPage from '@/components/settings/AccountSettings';

type LabRecord = { id: string; name: string; definition: string; host_id: string; invite_code: string };
type CurrentLabResponse = {
  role: 'host' | 'attendee';
  lab: LabRecord;
  members: Array<{ user_id: string; name: string; role: 'host' | 'attendee' }>;
  can_manage: boolean;
};

const USER_ID_KEY = 'dashboardUserId';
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000';

export default function Settings() {
  const [hostData, setHostData] = useState<CurrentLabResponse | null>(null);

  const getUserId = () => {
    const stored = window.localStorage.getItem(USER_ID_KEY);
    if (stored) return stored;
    const generated = 'demo-user';
    window.localStorage.setItem(USER_ID_KEY, generated);
    return generated;
  };

  useEffect(() => {
    const loadRoleContext = async () => {
      const res = await fetch(`${API_BASE_URL}/labs/current`, {
        credentials: 'include',
        headers: { 'X-User-Id': getUserId() },
      });

      if (!res.ok) {
        setHostData(null);
        return;
      }

      const data = (await res.json()) as CurrentLabResponse;
      if (data.role === 'host' && data.can_manage) {
        setHostData(data);
      } else {
        setHostData(null);
      }
    };

    loadRoleContext();
  }, []);

  const handleGenerateInviteCode = async () => {
    const res = await fetch(`${API_BASE_URL}/labs/settings/invite-code`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-User-Id': getUserId() },
    });

    if (!res.ok || !hostData) return;

    const data = (await res.json()) as { invite_code: string };
    setHostData({
      ...hostData,
      lab: {
        ...hostData.lab,
        invite_code: data.invite_code,
      },
    });
  };

  const handleRemoveMember = async (attendeeUserId: string) => {
    const res = await fetch(`${API_BASE_URL}/labs/settings/remove-member`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-User-Id': getUserId(),
      },
      body: JSON.stringify({ attendee_user_id: attendeeUserId }),
    });

    if (!res.ok || !hostData) return;

    setHostData({
      ...hostData,
      members: hostData.members.filter((m) => m.user_id !== attendeeUserId),
    });
  };

  if (!hostData) {
    return <AccountSettingsPage />;
  }

  return (
    <AccountSettingsPage
      isHost
      hostLab={{
        name: hostData.lab.name,
        inviteCode: hostData.lab.invite_code,
        members: hostData.members,
      }}
      onGenerateInviteCode={handleGenerateInviteCode}
      onRemoveMember={handleRemoveMember}
    />
  );
}
