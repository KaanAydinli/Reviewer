'use client';

import { useState } from 'react';
import { restartRound, type Paper } from '@/lib/papers';

type Props = {
  paper: Paper;
  onRestarted: (paper: Paper) => void;
};

export function RestartRoundButton({ paper, onRestarted }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      const updated = await restartRound(paper.id);
      onRestarted(updated);
      setConfirming(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to restart round');
    } finally {
      setBusy(false);
    }
  };

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="rounded-lg border border-neutral-200 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
      >
        Start Round {paper.round + 1}
      </button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
      <span className="font-medium text-amber-700 dark:text-amber-300">
        Reset workflow to round {paper.round + 1}?
      </span>
      <button
        type="button"
        disabled={busy}
        onClick={submit}
        className="rounded-md bg-amber-600 px-2 py-1 font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
      >
        Confirm
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="rounded-md border border-neutral-300 dark:border-neutral-700 px-2 py-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
      >
        Cancel
      </button>
      {error && <span className="text-rose-600 dark:text-rose-300">{error}</span>}
    </div>
  );
}
