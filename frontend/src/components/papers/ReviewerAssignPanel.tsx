'use client';

import { useEffect, useState } from 'react';
import {
  assignReviewers,
  listReviewerCandidates,
  type Candidate,
  type Paper,
} from '@/lib/papers';
import { Avatar } from './ReviewerStatusList';

type Props = {
  paper: Paper;
  onAssigned: (paper: Paper) => void;
  onClose?: () => void;
};

export function ReviewerAssignPanel({ paper, onAssigned, onClose }: Props) {
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deadline, setDeadline] = useState<string>('');
  const [responseDeadline, setResponseDeadline] = useState<string>('');
  const [paperDeadline, setPaperDeadline] = useState<string>(paper.meta.paper_deadline ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listReviewerCandidates(paper.id)
      .then((data) => { if (!cancelled) setCandidates(data); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load candidates'); });
    return () => { cancelled = true; };
  }, [paper.id]);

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
    if (selected.size === 0) { setError('Pick at least one reviewer'); return; }
    if (!deadline) { setError('Set a review deadline'); return; }
    if (responseDeadline && deadline && responseDeadline >= deadline) {
      setError('Response deadline must be earlier than the review deadline');
      return;
    }
    if (paperDeadline && deadline && deadline > paperDeadline) {
      setError('Review deadline cannot be later than the paper deadline');
      return;
    }
    setBusy(true);
    try {
      const updated = await assignReviewers(
        paper.id,
        [...selected],
        deadline,
        responseDeadline || undefined,
        paperDeadline || undefined,
      );
      onAssigned(updated);
      setSelected(new Set());
      setDeadline('');
      setResponseDeadline('');
      setPaperDeadline('');
      onClose?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to assign reviewers');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-x-3 gap-y-3 sm:grid-cols-3 sm:items-end">
        {/* Paper deadline — leftmost, read-only once set */}
        <div className="flex flex-col gap-1">
          <span className="text-xs text-neutral-500">
            Paper deadline
            {paper.meta.paper_deadline && (
              <span className="ml-1.5 text-[10px] text-neutral-400">(locked)</span>
            )}
          </span>
          <input
            type="date"
            lang="en"
            value={paperDeadline}
            min={deadline || undefined}
            disabled={!!paper.meta.paper_deadline}
            onChange={(e) => setPaperDeadline(e.target.value)}
            className="rounded-md border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1.5 text-sm text-neutral-900 dark:text-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
          />
        </div>

        {/* Response deadline */}
        <div className="flex flex-col gap-1">
          <span className="text-xs text-neutral-500">
            Response deadline
            <span className="ml-1 text-[10px] text-neutral-400">· no reply → accepted</span>
          </span>
          <input
            type="date"
            lang="en"
            value={responseDeadline}
            max={deadline || paperDeadline || undefined}
            onChange={(e) => setResponseDeadline(e.target.value)}
            className="rounded-md border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1.5 text-sm text-neutral-900 dark:text-neutral-100"
          />
        </div>

        {/* Review deadline */}
        <div className="flex flex-col gap-1">
          <span className="text-xs text-neutral-500">
            Review deadline <span className="text-rose-500">*</span>
          </span>
          <input
            type="date"
            lang="en"
            value={deadline}
            min={responseDeadline || undefined}
            max={paperDeadline || undefined}
            onChange={(e) => setDeadline(e.target.value)}
            className="rounded-md border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1.5 text-sm text-neutral-900 dark:text-neutral-100"
          />
        </div>
      </div>

      <div>
        <p className="text-xs text-neutral-500 mb-2">
          Sorted by workload — least-busy first. Host and authors are excluded.
        </p>
        {candidates === null && <p className="text-sm text-neutral-500">Loading candidates…</p>}
        {candidates?.length === 0 && (
          <p className="rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-6 text-center text-sm text-neutral-500">
            No eligible reviewers in this lab.
          </p>
        )}
        {candidates && candidates.length > 0 && (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {candidates.map((c) => {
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
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] ${
                        c.active_count === 0
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      {c.active_count === 0 ? 'Free' : `${c.active_count} active`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {error && (
        <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="flex items-center gap-2">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-neutral-200 dark:border-neutral-700 px-3 py-1.5 text-xs text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          onClick={submit}
          disabled={busy || selected.size === 0 || !deadline}
          className="ml-auto rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
        >
          {busy ? 'Assigning…' : `Assign${selected.size > 0 ? ` ${selected.size}` : ''}`}
        </button>
      </div>
    </div>
  );
}
