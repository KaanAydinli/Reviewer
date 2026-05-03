'use client';

import { useEffect, useState } from 'react';
import {
  assignReviewers,
  listReviewerCandidates,
  type Candidate,
  type Paper,
} from '@/lib/papers';
import { Avatar } from './ReviewerStatusList';
import { ReviewerListSkeleton } from '@/components/ui/skeleton';

type Props = {
  paper: Paper;
  onAssigned: (paper: Paper) => void;
  onClose?: () => void;
};

export function ReviewerAssignPanel({ paper, onAssigned, onClose }: Props) {
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deadline, setDeadline] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const candidateScopeKey = [
    paper.status,
    paper.round,
    paper.authors.map((author) => author.id).sort().join(','),
    paper.reviewers
      .map((reviewer) => `${reviewer.user.id}:${reviewer.status}:${reviewer.deadline ?? ''}`)
      .sort()
      .join(','),
  ].join('|');

  const activeReviewerIds = new Set(
    paper.reviewers
      .filter((r) => ['PENDING', 'RESCHEDULED', 'COMPLETED'].includes(r.status))
      .map((r) => r.user.id),
  );

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setError(null);
      try {
        const data = await listReviewerCandidates(paper.id);
        if (!cancelled) setCandidates(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load candidates');
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [paper.id, candidateScopeKey]);

  const toggle = (userId: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  const submit = async () => {
    setError(null);
    if (selected.size === 0) {
      setError('Pick at least one reviewer');
      return;
    }
    if (!deadline) {
      setError('Set a global deadline');
      return;
    }
    setBusy(true);
    try {
      const updated = await assignReviewers(paper.id, [...selected], deadline);
      onAssigned(updated);
      setSelected(new Set());
      setDeadline('');
      onClose?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to assign reviewers');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            Assign reviewers
          </h3>
          <p className="text-xs text-neutral-500">
            Sorted by current workload (least-busy first). Authors and host are excluded. The deadline is shared by the paper and reviewer assignments.
          </p>
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 uppercase tracking-wide">
            Global deadline
          </span>
          <input
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            min={today}
            className="rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 px-3 py-1.5 text-sm font-medium text-neutral-900 dark:text-neutral-100 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </label>
      </div>

      {candidates === null && <ReviewerListSkeleton count={4} />}

      {candidates && candidates.filter((c) => !activeReviewerIds.has(c.user.id)).length === 0 && (
        <p className="rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-6 text-center text-sm text-neutral-500">
          No eligible reviewers in this lab.
        </p>
      )}

      {candidates && candidates.length > 0 && (() => {
        const visible = candidates.filter((c) => !activeReviewerIds.has(c.user.id));
        const fresh = visible.filter((c) => !c.previous_rounds?.length);
        const previous = visible.filter((c) => !!c.previous_rounds?.length);

        const renderCard = (c: Candidate) => {
          const isOn = selected.has(c.user.id);
          return (
            <li key={c.user.id}>
              <button
                type="button"
                onClick={() => toggle(c.user.id)}
                className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition ${
                  isOn
                    ? 'border-primary bg-primary/10'
                    : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800/60'
                }`}
              >
                <Avatar name={c.user.display_name} photo={c.user.photo_url ?? undefined} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                    {c.user.display_name}
                  </p>
                  {c.user.email && (
                    <p className="truncate text-xs text-neutral-500">{c.user.email}</p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-0.5 shrink-0">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] ${
                      c.active_count === 0
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    {c.active_count === 0 ? 'Free' : `${c.active_count} active`}
                  </span>
                  {!!c.previous_rounds?.length && (
                    <span className="rounded-md px-2 py-0.5 text-[10px] bg-amber-500/10 text-amber-700 dark:text-amber-300">
                      Round {c.previous_rounds.join(', ')}
                    </span>
                  )}
                </div>
              </button>
            </li>
          );
        };

        return (
          <div className="space-y-3">
            {fresh.length > 0 && (
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {fresh.map(renderCard)}
              </ul>
            )}
            {previous.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-medium text-neutral-400 dark:text-neutral-500 uppercase tracking-wide">
                  Previously reviewed
                </p>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 opacity-70">
                  {previous.map(renderCard)}
                </ul>
              </div>
            )}
          </div>
        );
      })()}

      {error && (
        <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-neutral-200 dark:border-neutral-700 px-3 py-1.5 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          onClick={submit}
          disabled={busy}
          className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white shadow-sm transition hover:opacity-90 disabled:opacity-60"
        >
          {busy ? 'Assigning…' : `Assign ${selected.size || ''}`.trim()}
        </button>
      </div>
    </div>
  );
}
