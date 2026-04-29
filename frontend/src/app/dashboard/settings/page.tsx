'use client';

import { useEffect, useState } from 'react';
import AccountSettingsPage from '@/components/settings/AccountSettings';
import { useRouter } from 'next/navigation';
import { useLab } from '@/context/LabContext';
import {
  fetchCurrentLab,
  leaveLab,
  regenerateInviteCode,
  removeMember,
  type CurrentLabResponse,
} from '@/hooks/useLabApi';

export default function Settings() {
  const [currentData, setCurrentData] = useState<CurrentLabResponse | null>(null);

  const [initialProfile, setInitialProfile] = useState({ name: '', email: '', university: '', photoUrl: '' });

  useEffect(() => {
    // Read from localStorage (saved during onboarding)
    const name = localStorage.getItem('user:displayName') || '';
    const uni = localStorage.getItem('user:university') || '';
    const email = localStorage.getItem('user:email') || '';
    const photoUrl = localStorage.getItem('user:photoUrl') || '';
    setInitialProfile({ name, email, university: uni, photoUrl });

    const loadRoleContext = async () => {
      try {
        const data = await fetchCurrentLab();
        setCurrentData(data);
      } catch {
        setCurrentData(null);
      }
    };

    loadRoleContext();
  }, []);

  const isHost = !!currentData && currentData.role === 'host' && currentData.can_manage;

  const handleGenerateInviteCode = async () => {
    if (!currentData || !isHost) return;
    try {
      const data = await regenerateInviteCode();
      // invite_code lives on LabRecord (host view only)
      setCurrentData({
        ...currentData,
        lab: {
          ...currentData.lab,
          invite_code: data.invite_code,
        } as typeof currentData.lab,
      });
    } catch {
      // ignore
    }
  };

  const handleRemoveMember = async (attendeeUserId: string) => {
    if (!currentData || !isHost) return;
    try {
      await removeMember(attendeeUserId);
      setCurrentData({
        ...currentData,
        members: currentData.members.filter((m) => m.user_id !== attendeeUserId),
        member_count: currentData.member_count - 1,
      });
    } catch {
      // ignore
    }
  };

  const { refreshLabData } = useLab();
  const router = useRouter();

  const handleLeaveLab = async () => {
    try {
      await leaveLab();
      await refreshLabData();
      router.replace('/dashboard');
    } catch {
      // ignore
    }
  };

  if (!currentData) {
    return (
      <AccountSettingsPage 
        initialFullName={initialProfile.name}
        initialEmail={initialProfile.email}
        initialUniversity={initialProfile.university}
        initialPhotoUrl={initialProfile.photoUrl}
        onLeaveLab={handleLeaveLab} 
      />
    );
  }

  // invite_code is only present on the full LabRecord (returned for hosts)
  const inviteCode = 'invite_code' in currentData.lab ? currentData.lab.invite_code : '';

  return (
    <AccountSettingsPage
      isHost={isHost}
      hostLab={
        isHost
          ? {
              name: currentData.lab.name,
              inviteCode,
              members: currentData.members,
            }
          : undefined
      }
      attendeeLab={!isHost ? { name: currentData.lab.name } : undefined}
      initialFullName={initialProfile.name}
      initialEmail={initialProfile.email}
      initialUniversity={initialProfile.university}
      initialPhotoUrl={initialProfile.photoUrl}
      onGenerateInviteCode={handleGenerateInviteCode}
      onRemoveMember={handleRemoveMember}
      onLeaveLab={handleLeaveLab}
    />
  );
}
