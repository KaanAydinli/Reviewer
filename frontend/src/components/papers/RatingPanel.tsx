'use client';

import { useMemo, useState } from 'react';
import { submitRatings, type Paper, type RatingItem } from '@/lib/papers';
import { Avatar } from './ReviewerStatusList';

type Props = {
  paper: Paper;
  onSubmitted: (paper: Paper) => void;
};

type Draft = {
  qualityScore: number;
  quantityScore: number;
  timelinessScore: number;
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
      init[r.id] = {
        qualityScore: 5,
        quantityScore: 5,
        timelinessScore: 5,
        reason: '',
      };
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

  const setScore = (id: string, key: keyof Pick<Draft, 'qualityScore' | 'quantityScore' | 'timelinessScore'>, value: number) =>
    setDrafts((m) => ({ ...m, [id]: { ...m[id], [key]: value } }));
  const setReason = (id: string, reason: string) =>
    setDrafts((m) => ({ ...m, [id]: { ...m[id], reason } }));

  const submit = async () => {
    setError(null);
    const items: RatingItem[] = [];
    for (const r of completed) {
      const d = drafts[r.id];
      if (!d) continue;
      if (!d.reason.trim()) {
        setError(`Please add a reason for ${r.user.display_name}`);
        return;
      }
      items.push({
        reviewer_id: r.id,
        quality_score: d.qualityScore,
        quantity_score: d.quantityScore,
        timeliness_score: d.timelinessScore,
        reason_text: d.reason.trim(),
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
        Rate each reviewer on three dimensions from 1–5. A written reason is required for every rating.
      </p>
      {completed.map((r) => {
        const d =
          drafts[r.id] ??
          { qualityScore: 5, quantityScore: 5, timelinessScore: 5, reason: '' };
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
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-3">
              <ScoreField
                label="Quality"
                value={d.qualityScore}
                onChange={(v) => setScore(r.id, 'qualityScore', v)}
              />
              <ScoreField
                label="Quantity"
                value={d.quantityScore}
                onChange={(v) => setScore(r.id, 'quantityScore', v)}
              />
              <ScoreField
                label="Timeliness"
                value={d.timelinessScore}
                onChange={(v) => setScore(r.id, 'timelinessScore', v)}
              />
            </div>

            <textarea
              value={d.reason}
              onChange={(e) => setReason(r.id, e.target.value)}
              rows={2}
              placeholder="Briefly explain your rating (required)"
              className={`mt-3 w-full rounded-md border bg-neutral-50 dark:bg-neutral-950 px-2 py-1 text-sm focus:outline-none ${
                d.reason.trim()
                  ? 'border-neutral-200 dark:border-neutral-700 focus:border-primary'
                  : 'border-amber-500/40 focus:border-amber-500'
              }`}
            />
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

function ScoreField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="mb-1 text-xs font-medium uppercase tracking-wide text-neutral-500">
        {label}
      </div>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-label={`${label} ${n} stars`}
            className={`text-xl leading-none transition ${
              n <= value ? 'text-amber-400' : 'text-neutral-300 dark:text-neutral-600'
            }`}
          >
            ★
          </button>
        ))}
      </div>
    </div>
  );
}
