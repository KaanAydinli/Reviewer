'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import LabContent from '@/components/lab/LabContent';
import { fetchCurrentLab, updateLabSettings, type CurrentLabResponse } from '@/hooks/useLabApi';

export default function HostLabPage() {
  const router = useRouter();
  const [current, setCurrent] = useState<CurrentLabResponse | null>(null);

  useEffect(() => {
    const validate = async () => {
      try {
        const data = await fetchCurrentLab();

        if (data.role !== 'host') {
          // Role mismatch — redirect to correct view
          router.replace('/dashboard/lab/attendee');
          return;
        }

        setCurrent(data);
      } catch {
        // No session / no lab → back to dashboard which will show modal
        router.replace('/dashboard');
      }
    };

    validate();
  }, [router]);

  const handleUpdateDefinition = async (nextDefinition: string) => {
    if (!current) return;
    try {
      const { lab } = await updateLabSettings({ definition: nextDefinition });
      setCurrent({ ...current, lab });
    } catch {
      // ignore — UI stays unchanged; show error if needed
    }
  };

  if (!current) {
    // Minimal loading state prevents the null-flash
    return (
      <div className="flex h-full items-center justify-center">
        <span className="text-sm text-neutral-400">Loading lab...</span>
      </div>
    );
  }

  const members = current.members.map((m) => ({
    name: m.name,
    role: m.role === 'host' ? 'Host' : 'Attendee',
    is_me: m.is_me,
    user_id: m.user_id,
    email: m.email,
  }));

  return (
    <LabContent
      labId={current.lab.id}
      labName={current.lab.name}
      labDefinition={current.lab.definition}
      members={members}
      onUpdateDefinition={handleUpdateDefinition}
      inviteCode={(current.lab as any).invite_code}
      onBack={() => router.push('/dashboard?view=selector')}
      memberCount={current.member_count}
    />
  );
}
