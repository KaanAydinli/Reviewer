'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import MemberLabContent from '@/components/lab/MemberLabContent';
import { fetchCurrentLab, leaveLab, type CurrentLabResponse } from '@/hooks/useLabApi';

export default function AttendeeLabPage() {
  const router = useRouter();
  const [current, setCurrent] = useState<CurrentLabResponse | null>(null);

  useEffect(() => {
    const validate = async () => {
      try {
        const data = await fetchCurrentLab();

        if (data.role === 'host') {
          router.replace('/dashboard/lab/host');
          return;
        }

        setCurrent(data);
      } catch {
        router.replace('/dashboard');
      }
    };

    validate();
  }, [router]);

  const handleLeaveLab = async () => {
    try {
      const result = await leaveLab();
      if (result.next_selected_lab_id) {
        // Still has other labs — reload the attendee view
        const data = await fetchCurrentLab();
        setCurrent(data);
      } else {
        // No more labs — go back to dashboard (modal will appear)
        router.replace('/dashboard');
      }
    } catch {
      // ignore
    }
  };

  if (!current) {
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
  }));

  return (
    <MemberLabContent
      labId={current.lab.id}
      labName={current.lab.name}
      labDefinition={current.lab.definition}
      members={members}
      onLeaveLab={handleLeaveLab}
      memberCount={current.member_count}
    />
  );
}
