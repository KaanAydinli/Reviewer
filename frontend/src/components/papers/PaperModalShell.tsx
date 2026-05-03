'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { PaperDetailLayout } from '@/components/papers/PaperDetailLayout';
import { getPaper, type Paper } from '@/lib/papers';
import { getCurrentUser } from '@/lib/api';
import { useLab } from '@/context/LabContext';
import { PaperDetailSkeleton } from '@/components/ui/skeleton';

type Props = {
  paperId: string;
};

export function PaperModalShell({ paperId }: Props) {
  const router = useRouter();
  const [paper, setPaper] = useState<Paper | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const { role, labData } = useLab();

  useEffect(() => {
    if (!paperId) return;
    let cancelled = false;
    Promise.all([getPaper(paperId), getCurrentUser()])
      .then(([p, u]) => {
        if (cancelled) return;
        setPaper(p);
        if (u?.id) setCurrentUserId(u.id);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load paper');
      });
    return () => {
      cancelled = true;
    };
  }, [paperId]);

  // Close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') router.back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router]);

  // Lock body scroll while modal is open so the lab UI behind doesn't scroll
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const isHost = role === 'host' && labData?.hosted_lab?.id === paper?.lab_id;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-neutral-950/40 backdrop-blur-md px-4 py-6 sm:px-6 sm:py-10">
      {/* Backdrop click closes */}
      <button
        type="button"
        aria-label="Close"
        onClick={() => router.back()}
        className="fixed inset-0 -z-10 cursor-default"
      />

      <div className="relative flex max-h-[calc(100vh-3rem)] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-950 sm:max-h-[calc(100vh-5rem)]">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Close"
          className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-500 shadow-sm transition hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
        >
          <X size={14} />
        </button>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-7 sm:px-8 sm:py-8">
          {error && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-300">
              {error}
            </p>
          )}

          {!paper && !error && <PaperDetailSkeleton />}

          {paper && currentUserId && (
            <PaperDetailLayout
              paper={paper}
              currentUserId={currentUserId}
              isHost={isHost}
              onPaperChange={setPaper}
            />
          )}
        </div>
      </div>
    </div>
  );
}
