'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import MemberLabContent from '@/components/lab/MemberLabContent';

type LabRecord = { id: string; name: string; definition: string; host_id: string; invite_code: string };
type CurrentLabResponse = {
  role: 'host' | 'attendee';
  lab: LabRecord;
  members: Array<{ user_id: string; name: string; role: 'host' | 'attendee' }>;
  can_manage: boolean;
};

const USER_ID_KEY = 'dashboardUserId';
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000';

export default function AttendeeLabPage() {
  const router = useRouter();
  const [current, setCurrent] = useState<CurrentLabResponse | null>(null);

  const getUserId = () => {
    const stored = window.localStorage.getItem(USER_ID_KEY);
    if (stored) return stored;
    const generated = 'demo-user';
    window.localStorage.setItem(USER_ID_KEY, generated);
    return generated;
  };

  useEffect(() => {
    const validate = async () => {
      const res = await fetch(`${API_BASE_URL}/labs/current`, {
        credentials: 'include',
        headers: { 'X-User-Id': getUserId() },
      });

      if (!res.ok) {
        router.replace('/dashboard');
        return;
      }

      const data = (await res.json()) as CurrentLabResponse;

      if (data.role === 'host') {
        router.replace('/dashboard/lab/host');
        return;
      }

      setCurrent(data);
    };

    validate();
  }, [router]);

  if (!current) return null;

  const members = current.members.map((m) => ({
    name: m.name,
    role: m.role === 'host' ? 'Host' : 'Attendee',
  }));

  return (
    <MemberLabContent
      labId={current.lab.id}
      labName={current.lab.name}
      labDefinition={current.lab.definition}
      members={members}
    />
  );
}
