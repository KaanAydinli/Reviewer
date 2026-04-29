'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Navigation from '@/components/navigation/Navigation';
import { PaperDetailLayout } from '@/components/papers/PaperDetailLayout';
import { getPaper, type Paper } from '@/lib/papers';
import { getCurrentUser } from '@/lib/api';
import { useLab } from '@/context/LabContext';

export default function PaperDetailPage() {
  const params = useParams();
  const router = useRouter();
  const paperId = typeof params?.paperId === 'string' ? params.paperId : Array.isArray(params?.paperId) ? params.paperId[0] : '';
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

  const isHost = role === 'host' && labData?.hosted_lab?.id === paper?.lab_id;

  return (
    <>
      <Navigation />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <button
          type="button"
          onClick={() => router.back()}
          className="mb-4 text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
        >
          ← Back
        </button>

        {error && (
          <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-300">
            {error}
          </p>
        )}

        {!paper && !error && <p className="text-sm text-neutral-500">Loading paper…</p>}

        {paper && currentUserId && (
          <PaperDetailLayout
            paper={paper}
            currentUserId={currentUserId}
            isHost={isHost}
            onPaperChange={setPaper}
          />
        )}
      </main>
    </>
  );
}
