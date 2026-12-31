'use client';

import { useState } from 'react';
import {
  REVIEWER_STATUS_LABEL,
  removeReviewer,
  resolveReviewerRequest,
  type Paper,
  type Reviewer,
} from '@/lib/papers';

type Props = {
  paper: Paper;
  isHost: boolean;
  onChange: (paper: Paper) => void;
};

const STATUS_DOT: Record<string, string> = {
  PENDING: 'bg-amber-500',
  COMPLETED: 'bg-emerald-600',
  DECLINED: 'bg-rose-500',
  RESCHEDULED: 'bg-amber-500',
};

export function ReviewerStatusList({ paper, isHost, onChange }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<Record<string, string>>({});
  const [overrideRequestId, setOverrideRequestId] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  const unassign = async (reviewerId: string) => {
    setError(null);
    setRemoving(reviewerId);
    try {
      const updated = await removeReviewer(paper.id, reviewerId);
      onChange(updated);
      setConfirmRemove(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to remove reviewer');
    } finally {
      setRemoving(null);
    }
  };

  const resolveRequest = async (
    requestId: string,
    decision: 'APPROVE' | 'REJECT',
    requestedDate?: string | null,
    customDate?: string,
  ) => {
    setError(null);
    setBusy(requestId);
    try {
      const newDeadline =
        decision === 'APPROVE' && customDate
          ? customDate
          : decision === 'APPROVE' && requestedDate
          ? requestedDate
          : undefined;
      const updated = await resolveReviewerRequest(
        paper.id,
        requestId,
        decision,
        newDeadline ?? undefined,
      );
      onChange(updated);
      setOverrideRequestId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to resolve request');
    } finally {
      setBusy(null);
    }
  };

  if (!paper.reviewers.length) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-6 text-center text-sm text-neutral-500 dark:text-neutral-400">
        No reviewers assigned yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
          {error}
        </p>
      )}
      {paper.reviewers.map((r) => {
        const minOverrideDate = (() => {
          if (!r.deadline) return today;
          const d = new Date(`${r.deadline}T00:00:00`);
          d.setDate(d.getDate() + 1);
          const afterOwn = d.toISOString().slice(0, 10);
          return afterOwn > today ? afterOwn : today;
        })();
        return (
          <ReviewerRow
            key={r.id}
            reviewer={r}
            isHost={isHost}
            busy={busy === (r.pending_request?.id ?? '')}
            rescheduleDate={
              r.pending_request?.id ? rescheduleDate[r.pending_request.id] : undefined
            }
            showOverride={overrideRequestId === (r.pending_request?.id ?? '')}
            onChangeRescheduleDate={(d) => {
              if (r.pending_request?.id) {
                setRescheduleDate((m) => ({ ...m, [r.pending_request!.id]: d }));
              }
            }}
            onShowOverride={() => r.pending_request && setOverrideRequestId(r.pending_request.id)}
            onCancelOverride={() => setOverrideRequestId(null)}
            onResolve={(decision, customDate) =>
              r.pending_request &&
              resolveRequest(
                r.pending_request.id,
                decision,
                r.pending_request.requested_date,
                customDate,
              )
            }
            minOverrideDate={minOverrideDate}
            confirmRemove={confirmRemove === r.id}
            removing={removing === r.id}
            onAskRemove={() => setConfirmRemove(r.id)}
            onCancelRemove={() => setConfirmRemove(null)}
            onConfirmRemove={() => unassign(r.id)}
          />
        );
      })}
    </div>
  );
}

function ReviewerRow({
  reviewer: r,
  isHost,
  busy,
  rescheduleDate,
  showOverride,
  onChangeRescheduleDate,
  onShowOverride,
  onCancelOverride,
  onResolve,
  minOverrideDate,
  confirmRemove,
  removing,
  onAskRemove,
  onCancelRemove,
  onConfirmRemove,
}: {
  reviewer: Reviewer;
  isHost: boolean;
  busy: boolean;
  rescheduleDate?: string;
  showOverride: boolean;
  onChangeRescheduleDate: (d: string) => void;
  onShowOverride: () => void;
  onCancelOverride: () => void;
  onResolve: (decision: 'APPROVE' | 'REJECT', customDate?: string) => void;
  minOverrideDate: string;
  confirmRemove: boolean;
  removing: boolean;
  onAskRemove: () => void;
  onCancelRemove: () => void;
  onConfirmRemove: () => void;
}) {
  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Avatar name={r.user.display_name} photo={r.user.photo_url ?? undefined} />
          <div>
            <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
              {r.user.display_name}
            </p>
            {r.user.email && (
              <p className="text-xs text-neutral-500">{r.user.email}</p>
            )}
            <p className="mt-1 flex items-center gap-1.5 text-xs">
              <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[r.status]}`} />
              <span className="text-neutral-600 dark:text-neutral-300">
                {REVIEWER_STATUS_LABEL[r.status]}
                {r.deadline ? ` · due ${r.deadline}` : ''}
              </span>
            </p>
          </div>
        </div>
        {isHost && (
          confirmRemove ? (
            <div className="flex flex-shrink-0 items-center gap-1.5 text-xs">
              <span className="text-rose-700 dark:text-rose-300">Remove?</span>
              <button
                type="button"
                disabled={removing}
                onClick={onConfirmRemove}
                className="rounded-md bg-rose-600 px-2 py-0.5 font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {removing ? '…' : 'Yes'}
              </button>
              <button
                type="button"
                onClick={onCancelRemove}
                className="rounded-md border border-neutral-300 dark:border-neutral-700 px-2 py-0.5 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                No
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onAskRemove}
              className="flex-shrink-0 rounded-md border border-rose-500/40 bg-rose-500/5 px-2 py-0.5 text-[11px] font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/10"
            >
              Unassign
            </button>
          )
        )}
      </div>

      {isHost && r.pending_request && (
        <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs">
          <p className="font-medium text-amber-700 dark:text-amber-300">
            {r.pending_request.type === 'DECLINE' ? 'Decline' : 'Reschedule'} requested
          </p>
          <p className="mt-1 text-neutral-600 dark:text-neutral-300">
            {r.pending_request.reason}
          </p>
          {r.pending_request.requested_date && (
            <p className="mt-1 text-neutral-500">
              Requested date: <strong>{r.pending_request.requested_date}</strong>
            </p>
          )}
          {r.pending_request.type === 'RESCHEDULE' ? (
            <>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onResolve('APPROVE')}
                  className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  Accept
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onResolve('REJECT')}
                  className="rounded-md border border-neutral-300 px-2.5 py-1 text-[11px] hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
                >
                  Decline
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={showOverride ? onCancelOverride : onShowOverride}
                  className="rounded-md border border-amber-400/60 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
                >
                  Assign new date
                </button>
              </div>

              {showOverride && (
                <div className="mt-3 rounded-md border border-amber-500/20 bg-amber-500/10 p-2">
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="flex flex-col text-[11px] font-medium text-amber-800 dark:text-amber-200">
                      New date
                      <input
                        type="date"
                        value={rescheduleDate ?? ''}
                        onChange={(e) => onChangeRescheduleDate(e.target.value)}
                        min={minOverrideDate}
                        className="mt-0.5 rounded-md border border-amber-300/70 bg-amber-100/70 px-2 py-1 text-xs text-amber-950 shadow-sm outline-none hover:bg-amber-100 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 dark:border-amber-500/30 dark:bg-neutral-800/80 dark:text-neutral-100 dark:hover:bg-neutral-800"
                        style={{ colorScheme: 'auto' }}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busy || !rescheduleDate}
                      onClick={() => onResolve('APPROVE', rescheduleDate)}
                      className="rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-50"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onCancelOverride}
                      className="rounded-md px-2.5 py-1 text-[11px] text-neutral-500 hover:text-neutral-800 disabled:opacity-50 dark:text-neutral-400 dark:hover:text-neutral-200"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => onResolve('APPROVE')}
                className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                Accept
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onResolve('REJECT')}
                className="rounded-md border border-neutral-300 px-2.5 py-1 text-[11px] hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
              >
                Decline
              </button>
            </div>
          )}
        </div>
      )}

      {isHost && r.reason_text && r.status === 'DECLINED' && (
        <p className="mt-3 rounded-lg bg-rose-500/5 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          Declined: {r.reason_text}
        </p>
      )}
    </div>
  );
}

export function Avatar({ name, photo }: { name: string; photo?: string }) {
  if (photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photo}
        alt={name}
        className="h-8 w-8 rounded-full object-cover"
      />
    );
  }
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
      {initials || '?'}
    </span>
  );
}
