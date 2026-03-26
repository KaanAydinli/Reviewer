'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import LabContent from '@/components/lab/LabContent';

type LabRecord = { id: string; name: string; definition: string; host_id: string; invite_code: string };
type CurrentLabResponse = {
  role: 'host' | 'attendee';
  lab: LabRecord;
  members: Array<{ user_id: string; name: string; role: 'host' | 'attendee' }>;
  can_manage: boolean;
};

const USER_ID_KEY = 'dashboardUserId';
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000';

export default function HostLabPage() {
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

      if (data.role !== 'host') {
        router.replace('/dashboard/lab/attendee');
        return;
      }

      setCurrent(data);
    };

    validate();
  }, [router]);

  const handleUpdateDefinition = async (nextDefinition: string) => {
    const res = await fetch(`${API_BASE_URL}/labs/settings/definition`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-User-Id': getUserId(),
      },
      body: JSON.stringify({ definition: nextDefinition }),
    });

    if (!res.ok || !current) return;

    setCurrent({
      ...current,
      lab: {
        ...current.lab,
        definition: nextDefinition,
      },
    });
  };

  if (!current) return null;

  const members = current.members.map((m) => ({
    name: m.name,
    role: m.role === 'host' ? 'Host' : 'Attendee',
  }));

  return (
    <LabContent
      labId={current.lab.id}
      labName={current.lab.name}
      labDefinition={current.lab.definition}
      members={members}
      onUpdateDefinition={handleUpdateDefinition}
    />
  );
}
