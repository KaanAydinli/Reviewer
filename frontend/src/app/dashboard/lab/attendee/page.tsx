'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import MemberLabContent from '@/components/lab/MemberLabContent';
import { useLab } from '@/context/LabContext';
import { fetchCurrentLab, leaveLab, type CurrentLabResponse } from '@/hooks/useLabApi';
import { listPapers, type Paper } from '@/lib/papers';
import { LabContentSkeleton } from '@/components/ui/skeleton';

export default function AttendeeLabPage() {
  const router = useRouter();
  const { refreshLabData, selectedLabId } = useLab();
  const [current, setCurrent] = useState<CurrentLabResponse | null>(null);
  const [initialPapers, setInitialPapers] = useState<Paper[] | null>(null);
  // null = still loading, string = something went wrong
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const validate = async () => {
      try {
        // Lab + papers in parallel — papers is the default tab.
        const [data, papersData] = await Promise.all([
          fetchCurrentLab(),
          selectedLabId
            ? listPapers(selectedLabId).catch(() => null)
            : Promise.resolve<Paper[] | null>(null),
        ]);

        if (cancelled) return;

        if (data.role === 'host') {
          router.replace('/dashboard/lab/host');
          return;
        }

        setCurrent(data);
        if (papersData && selectedLabId === data.lab.id) {
          setInitialPapers(papersData);
        }
      } catch (err: any) {
        // Don't redirect here — redirecting on error is what caused the
        // dashboard ↔ attendee infinite loop. Surface the error instead
        // and let the user decide what to do.
        if (!cancelled) setError(err?.message ?? 'Could not load lab data.');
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

  const handleLeaveLab = async () => {
    try {
      const result = await leaveLab();
      await refreshLabData();
      if (result.next_selected_lab_id) {
        const data = await fetchCurrentLab();
        setCurrent(data);
      } else {
        router.replace('/dashboard');
      }
    } catch {
      // ignore
    }
  };

  // Error state — shown instead of redirecting to prevent the loop
  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-center p-8">
        <p className="text-sm text-neutral-500 dark:text-neutral-400 max-w-xs">
          {error}
        </p>
        <div className="flex gap-3">
          <button
            onClick={() => { setError(null); window.location.reload(); }}
            className="text-sm px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors"
          >
            Retry
          </button>
          <button
            onClick={() => router.replace('/dashboard?view=selector')}
            className="text-sm px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!current) {
    return <LabContentSkeleton />;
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
      onBack={() => router.push('/dashboard?view=selector')}
      memberCount={current.member_count}
      onRefreshLab={handleRefreshLab}
      initialPapers={initialPapers}
    />
  );
}
