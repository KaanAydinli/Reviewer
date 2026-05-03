'use client';

import { useState } from 'react';
import {
  completeReview,
  declineReview,
  rescheduleReview,
  type Paper,
  type Reviewer,
} from '@/lib/papers';

type Props = {
  paper: Paper;
  reviewer: Reviewer;
  onUpdated: (paper: Paper) => void;
};

type Mode = 'idle' | 'decline' | 'reschedule';

export function ReviewPanel({ paper: _paper, reviewer, onUpdated }: Props) {
  const paper = _paper;
  const [mode, setMode] = useState<Mode>('idle');
  const [reason, setReason] = useState('');
  const [requestedDate, setRequestedDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const today = new Date().toISOString().slice(0, 10);
  const rescheduleMinDate = (() => {
    if (!reviewer.deadline) return today;
    const d = new Date(`${reviewer.deadline}T00:00:00`);
    d.setDate(d.getDate() + 1);
    const afterOwn = d.toISOString().slice(0, 10);
    return afterOwn > today ? afterOwn : today;
  })();

  const finish = async () => {
    setError(null);
    setBusy(true);
    try {
      const updated = await completeReview(reviewer.id);
      onUpdated(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to complete review');
    } finally {
      setBusy(false);
    }
  };

  const submitDecline = async () => {
    setError(null);
    if (reason.trim().length < 3) {
      setError('Reason is required (min 3 characters)');
      return;
    }
    setBusy(true);
    try {
      const updated = await declineReview(reviewer.id, reason.trim());
      onUpdated(updated);
      setMode('idle');
      setReason('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to submit decline');
    } finally {
      setBusy(false);
    }
  };

  const submitReschedule = async () => {
    setError(null);
    if (reason.trim().length < 3) {
      setError('Reason is required (min 3 characters)');
      return;
    }
    if (!requestedDate) {
      setError('Pick a requested deadline');
      return;
    }
    if (requestedDate < rescheduleMinDate) {
      setError(
        reviewer.deadline
          ? `Requested deadline must be after your current deadline (${reviewer.deadline})`
          : 'Requested deadline cannot be in the past'
      );
      return;
    }
    setBusy(true);
    try {
      const updated = await rescheduleReview(reviewer.id, reason.trim(), requestedDate);
      onUpdated(updated);
      setMode('idle');
      setReason('');
      setRequestedDate('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to submit reschedule');
    } finally {
      setBusy(false);
    }
  };

  if (reviewer.status !== 'PENDING') {
    return (
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 text-sm">
        <p className="text-neutral-700 dark:text-neutral-200">
          Your review is <strong>{reviewer.status.toLowerCase()}</strong>.
        </p>
      </div>
    );
  }

  if (reviewer.pending_request) {
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm">
        <p className="font-medium text-amber-700 dark:text-amber-300">
          {reviewer.pending_request.type === 'DECLINE' ? 'Decline' : 'Reschedule'} request pending host review
        </p>
        <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
          {reviewer.pending_request.reason}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={finish}
          disabled={busy}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
        >
          {busy ? 'Submitting…' : 'Finish Review'}
        </button>
        <button
          type="button"
          onClick={() => setMode(mode === 'decline' ? 'idle' : 'decline')}
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300 hover:bg-rose-500/15"
        >
          Decline
        </button>
        <button
          type="button"
          onClick={() => setMode(mode === 'reschedule' ? 'idle' : 'reschedule')}
          className="rounded-lg border border-blue-500/40 bg-blue-500/10 px-3 py-2 text-sm text-blue-700 dark:text-blue-300 hover:bg-blue-500/15"
        >
          Reschedule
        </button>
      </div>

      {(mode === 'decline' || mode === 'reschedule') && (
        <div className="space-y-2 rounded-lg border border-neutral-200 dark:border-neutral-800 p-3">
          <label className="block text-xs text-neutral-500">
            Reason
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-md border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-2 py-1 text-sm"
            />
          </label>
          {mode === 'reschedule' && (
            <label className="block text-xs text-neutral-500">
              Requested deadline
              <input
                type="date"
                value={requestedDate}
                onChange={(e) => setRequestedDate(e.target.value)}
                min={rescheduleMinDate}
                className="mt-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-1 text-sm"
              />
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMode('idle')}
              className="rounded-md border border-neutral-200 dark:border-neutral-700 px-3 py-1 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={mode === 'decline' ? submitDecline : submitReschedule}
              className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              Submit
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
