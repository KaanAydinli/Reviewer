'use client';

import { useMemo, useState } from 'react';
import { submitRatings, type Paper, type RatingItem } from '@/lib/papers';
import { Avatar } from './ReviewerStatusList';

type Props = {
  paper: Paper;
  onSubmitted: (paper: Paper) => void;
};

type Draft = {
  rating: number;
  reason: string;
};

export function RatingPanel({ paper, onSubmitted }: Props) {
  const completed = useMemo(
    () => paper.reviewers.filter((r) => r.status === 'COMPLETED'),
    [paper.reviewers],
  );

  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => {
    const init: Record<string, Draft> = {};
    completed.forEach((r) => {
      init[r.id] = { rating: 5, reason: '' };
    });
    return init;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (completed.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-6 text-sm text-neutral-500">
        No completed reviewers to rate.
      </div>
    );
  }

  const setRating = (id: string, rating: number) =>
    setDrafts((m) => ({ ...m, [id]: { ...m[id], rating } }));
  const setReason = (id: string, reason: string) =>
    setDrafts((m) => ({ ...m, [id]: { ...m[id], reason } }));

  const submit = async () => {
    setError(null);
    const items: RatingItem[] = [];
    for (const r of completed) {
      const d = drafts[r.id];
      if (!d) continue;
      if (d.rating < 3 && !d.reason.trim()) {
        setError(`Please add a reason for ${r.user.display_name} (rating below 3)`);
        return;
      }
      items.push({
        reviewer_id: r.id,
        rating: d.rating,
        reason_text: d.reason.trim() || null,
      });
    }
    setBusy(true);
    try {
      const updated = await submitRatings(paper.id, items);
      onSubmitted(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to submit ratings');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-neutral-600 dark:text-neutral-300">
        Rate each reviewer 1–5. Ratings below 3 require a written reason.
      </p>
      {completed.map((r) => {
        const d = drafts[r.id] ?? { rating: 5, reason: '' };
        return (
          <div
            key={r.id}
            className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar name={r.user.display_name} photo={r.user.photo_url ?? undefined} />
                <div>
                  <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                    {r.user.display_name}
                  </p>
                  {r.user.email && (
                    <p className="text-xs text-neutral-500">{r.user.email}</p>
                  )}
                </div>
              </div>
              <Stars value={d.rating} onChange={(v) => setRating(r.id, v)} />
            </div>
            {d.rating < 3 && (
              <textarea
                value={d.reason}
                onChange={(e) => setReason(r.id, e.target.value)}
                rows={2}
                placeholder="Reason for low rating (required)"
                className="mt-3 w-full rounded-md border border-rose-500/40 bg-rose-500/5 px-2 py-1 text-sm focus:border-rose-500 focus:outline-none"
              />
            )}
          </div>
        );
      })}

      {error && (
        <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={submit}
          disabled={busy}
          className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:opacity-90 disabled:opacity-60"
        >
          {busy ? 'Submitting…' : 'Submit ratings'}
        </button>
      </div>
    </div>
  );
}

function Stars({
  value,
  onChange,
}: {
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          aria-label={`${n} stars`}
          className={`text-xl leading-none transition ${
            n <= value ? 'text-amber-400' : 'text-neutral-300 dark:text-neutral-600'
          }`}
        >
          ★
        </button>
      ))}
    </div>
  );
}
