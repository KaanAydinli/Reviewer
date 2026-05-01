'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import LabContent from '@/components/lab/LabContent';
import { fetchCurrentLab, updateLabSettings, type CurrentLabResponse } from '@/hooks/useLabApi';
import { listPapers, type Paper } from '@/lib/papers';
import { useLab } from '@/context/LabContext';
import { LabContentSkeleton } from '@/components/ui/skeleton';

export default function HostLabPage() {
  const router = useRouter();
  const { selectedLabId } = useLab();
  const [current, setCurrent] = useState<CurrentLabResponse | null>(null);
  const [initialPapers, setInitialPapers] = useState<Paper[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const validate = async () => {
      try {
        // Kick the lab + papers fetches in parallel — papers is the
        // default tab so pre-loading it removes a sequential round trip
        // on first paint.
        const [labData, papersData] = await Promise.all([
          fetchCurrentLab(),
          selectedLabId
            ? listPapers(selectedLabId).catch(() => null)
            : Promise.resolve<Paper[] | null>(null),
        ]);

        if (cancelled) return;

        if (labData.role !== 'host') {
          router.replace('/dashboard/lab/attendee');
          return;
        }

        setCurrent(labData);
        // Only trust pre-fetched papers if they belong to this lab.
        if (papersData && selectedLabId === labData.lab.id) {
          setInitialPapers(papersData);
        }
      } catch {
        if (!cancelled) router.replace('/dashboard');
      }
    };

    validate();
    return () => {
      cancelled = true;
    };
  }, [router, selectedLabId]);

  const handleRefreshLab = async () => {
    try {
      const data = await fetchCurrentLab();
      setCurrent(data);
    } catch {
      /* ignore — keep current view */
    }
  };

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
    return <LabContentSkeleton />;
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
      onRefreshLab={handleRefreshLab}
      initialPapers={initialPapers}
    />
  );
}
