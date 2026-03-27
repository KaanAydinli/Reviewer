'use client';

import { useEffect, useState } from 'react';
import AccountSettingsPage from '@/components/settings/AccountSettings';
import {
  fetchCurrentLab,
  regenerateInviteCode,
  removeMember,
  type CurrentLabResponse,
} from '@/hooks/useLabApi';

export default function Settings() {
  const [hostData, setHostData] = useState<CurrentLabResponse | null>(null);

  useEffect(() => {
    const loadRoleContext = async () => {
      try {
        const data = await fetchCurrentLab();
        if (data.role === 'host' && data.can_manage) {
          setHostData(data);
        }
      } catch {
        setHostData(null);
      }
    };

    loadRoleContext();
  }, []);

  const handleGenerateInviteCode = async () => {
    if (!hostData) return;
    try {
      const data = await regenerateInviteCode();
      // invite_code lives on LabRecord (host view only)
      setHostData({
        ...hostData,
        lab: {
          ...hostData.lab,
          invite_code: data.invite_code,
        } as typeof hostData.lab,
      });
    } catch {
      // ignore
    }
  };

  const handleRemoveMember = async (attendeeUserId: string) => {
    if (!hostData) return;
    try {
      await removeMember(attendeeUserId);
      setHostData({
        ...hostData,
        members: hostData.members.filter((m) => m.user_id !== attendeeUserId),
        member_count: hostData.member_count - 1,
      });
    } catch {
      // ignore
    }
  };

  if (!hostData) {
    return <AccountSettingsPage />;
  }

  // invite_code is only present on the full LabRecord (returned for hosts)
  const inviteCode = 'invite_code' in hostData.lab ? hostData.lab.invite_code : '';

  return (
    <AccountSettingsPage
      isHost
      hostLab={{
        name: hostData.lab.name,
        inviteCode,
        members: hostData.members,
      }}
      onGenerateInviteCode={handleGenerateInviteCode}
      onRemoveMember={handleRemoveMember}
    />
  );
}
