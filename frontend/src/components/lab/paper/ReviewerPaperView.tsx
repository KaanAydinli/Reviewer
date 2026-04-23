'use client';

import { useState, useEffect } from 'react';
import { ExternalLink, CheckCircle2, XCircle, Clock, ListChecks, BookOpen } from 'lucide-react';
import { getReviewerStats, markReviewerCompletion, submitReviewerRequest } from '@/lib/api';
import type { ReviewerInfo, ReviewerRequestOut, PaperOut } from '@/lib/api';

import { PaperStatusType } from './PaperDetailPanel';

type ReviewerPaperViewProps = {
  paperId: string;
  overleafUrl: string;
  status: PaperStatusType;
  reviewers: ReviewerInfo[];
  onOpenChecklist: () => void;
  checklistOpen: boolean;
  requests?: ReviewerRequestOut[];
  onPaperUpdated?: (paper: PaperOut) => void;
  /** The ID of the current user acting as reviewer (for fetching their stats) */
  currentReviewerId?: string;
};

const statusConfig: Record<string, string> = {
  draft: 'bg-neutral-200 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300',
  waiting: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
  reviewing: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
  review_done: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400',
  submitted: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-400',
  accepted: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400',
};

type ActionState = 'idle' | 'completed' | 'declined' | 'rescheduled';

const Divider = () => <div className="border-t border-border/60 my-4" />;

export function ReviewerPaperView({
  paperId: _paperId,
  overleafUrl,
  status,
  reviewers,
  onOpenChecklist,
  checklistOpen,
  requests = [],
  onPaperUpdated,
  currentReviewerId = 'r1', // demo default
}: ReviewerPaperViewProps) {
  const [actionState, setActionState] = useState<ActionState>('idle');
  const [activePaperCount, setActivePaperCount] = useState<number | null>(null);

  const [modalType, setModalType] = useState<'decline' | 'reschedule' | null>(null);
  const [modalReason, setModalReason] = useState('');
  const [requestedDate, setRequestedDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [completeError, setCompleteError] = useState<string | null>(null);

  // Check if current reviewer already has a pending request
  const activeRequest = requests?.find(r => r.reviewer_info.id === currentReviewerId && r.status === 'pending');

  const handleSubmitRequest = async () => {
    if (!modalType || !modalReason.trim()) return;
    if (modalType === 'reschedule' && !requestedDate) {
      setRequestError('Please select a requested new review date.');
      return;
    }
    setIsSubmitting(true);
    setRequestError(null);
    try {
      const updated = await submitReviewerRequest(
        _paperId,
        currentReviewerId,
        modalType,
        modalReason.trim(),
        modalType === 'reschedule' ? requestedDate : undefined,
      );
      // Re-trigger a fetch indirectly, or just trust the parent will refresh.
      // But we can locally override action state for immediate feedback.
      if (modalType === 'decline') setActionState('declined');
      else setActionState('rescheduled');
      setModalType(null);
      setModalReason('');
      setRequestedDate('');
      onPaperUpdated?.(updated);
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'Failed to submit request');
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    // Fetch this reviewer's stats to show workload
    getReviewerStats(currentReviewerId)
      .then((stats) => setActivePaperCount(stats.active_paper_count))
      .catch(() => setActivePaperCount(null));
  }, [currentReviewerId]);

  return (
    <div className="flex flex-col gap-5">
      <span className="text-xs font-semibold uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent-foreground dark:to-accent px-3 py-1 rounded-full w-fit border border-primary/20 bg-primary/5">
        Reviewer View
      </span>

      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">
          Status
        </span>
        <span
          className={`capitalize text-xs font-semibold px-3 py-1 rounded-full w-fit ${statusConfig[status]}`}
        >
          {status === 'reviewing' ? 'In Review' : status.replace('_', ' ')}
        </span>
      </div>

      {/* Reviewer workload badge */}
      {activePaperCount !== null && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border bg-muted/30">
          <BookOpen size={13} className="text-primary flex-shrink-0" />
          <span className="text-xs font-semibold text-foreground">
            You are reviewing{' '}
            <span className="text-primary">{activePaperCount}</span>{' '}
            active paper{activePaperCount !== 1 ? 's' : ''}
          </span>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {/* Overleaf */}
        <a
          href={overleafUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 bg-gradient-to-r from-primary to-accent-foreground dark:to-accent hover:opacity-90 text-white text-xs font-medium px-4 py-2.5 rounded-xl transition-all duration-200 shadow-sm hover:shadow-md"
        >
          <ExternalLink size={13} />
          Open in Overleaf
        </a>

        <Divider />

        {/* Review action buttons & requests */}
        {status === 'draft' ? (
          <div className="flex flex-col gap-2 p-4 text-center bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl">
            <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">Review Suspended</span>
            <span className="text-[10px] text-amber-700/80 dark:text-amber-400/80">This paper has been reverted to draft. You cannot submit a review checklist until the authors move it back to reviewing.</span>
          </div>
        ) : ['accepted', 'rejected'].includes(status) ? (
          <div className="flex flex-col gap-2 p-4 text-center bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl">
            <span className="text-xs text-green-700 dark:text-green-400 font-medium">Venue Decision Recorded</span>
            <span className="text-[10px] text-green-700/80 dark:text-green-400/80">The lab's submission process has concluded. Thank you for your contribution!</span>
          </div>
        ) : activeRequest || actionState === 'declined' || actionState === 'rescheduled' ? (
          <div className="flex flex-col gap-2 p-4 text-center bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl">
            <span className="text-xs text-blue-700 dark:text-blue-400 font-medium">
              {activeRequest?.type === 'decline' || actionState === 'declined' ? 'Decline Requested' : 'Reschedule Requested'}
            </span>
            <span className="text-[10px] text-blue-700/80 dark:text-blue-400/80">Waiting for host approval.</span>
          </div>
        ) : actionState === 'idle' ? (
          <>
            <button
              onClick={async () => {
                setCompleteError(null);
                try {
                  const updated = await markReviewerCompletion(_paperId, currentReviewerId, true);
                  setActionState('completed');
                  onPaperUpdated?.(updated);
                } catch (err) {
                  setCompleteError(err instanceof Error ? err.message : 'Failed to complete review');
                }
              }}
              className="flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-green-400 hover:opacity-90 text-white text-xs font-medium px-4 py-2.5 rounded-xl transition-all duration-200 shadow-sm hover:shadow-md"
            >
              <CheckCircle2 size={13} />
              Complete Review
            </button>

            <button
              onClick={() => setModalType('declined' as any)} // Using 'decline' as literal
              className="hidden" // Handled below
            />

            <button
              onClick={() => setModalType('decline')}
              className="flex items-center justify-center gap-2 text-sm font-medium px-4 py-2.5 rounded-xl border border-border bg-card hover:bg-muted/60 text-foreground text-xs transition-all duration-200"
            >
              <XCircle size={13} className="text-red-500" />
              Decline Review
            </button>

            <button
              onClick={() => setModalType('reschedule')}
              className="flex items-center justify-center gap-2 text-sm font-medium px-4 py-2.5 rounded-xl border border-border bg-card hover:bg-muted/60 text-foreground text-xs transition-all duration-200"
            >
              <Clock size={13} className="text-amber-500" />
              Reschedule Review
            </button>
          </>
        ) : (
          <>
            <div
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium border bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800`}
            >
              <CheckCircle2 size={13} /> Review Completed
            </div>
            <button
              onClick={async () => {
                setCompleteError(null);
                try {
                  const updated = await markReviewerCompletion(_paperId, currentReviewerId, false);
                  setActionState('idle');
                  onPaperUpdated?.(updated);
                } catch (err) {
                  setCompleteError(err instanceof Error ? err.message : 'Failed to undo completion');
                }
              }}
              className="text-xs text-muted-foreground hover:text-foreground underline text-center transition"
            >
              Undo
            </button>
          </>
        )}

        {completeError && <p className="text-[10px] text-red-500">{completeError}</p>}

        {status !== 'draft' && (
          <>
            <Divider />
            <button
              onClick={onOpenChecklist}
              className={`flex items-center justify-center gap-2 text-xs font-medium px-4 py-2.5 rounded-xl transition-all duration-200 border ${
                checklistOpen
                  ? 'bg-gradient-to-r from-primary/15 to-accent/10 border-primary/30 text-primary'
                  : 'border-border bg-card hover:bg-muted/60 text-foreground'
              }`}
            >
              <ListChecks
                size={13}
                className={checklistOpen ? 'text-primary' : 'text-muted-foreground'}
              />
              {checklistOpen ? 'Hide Checklist' : 'Review Checklist'}
            </button>
          </>
        )}
      </div>

      {/* Reviewers */}
      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">
          Reviewers on this paper
        </span>
        {reviewers.map((r) => (
          <div
            key={r.id}
            className="flex items-center gap-2.5 bg-muted/30 border border-border rounded-xl px-3 py-2"
          >
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-accent-foreground dark:to-accent flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
              {r.avatar}
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-xs text-foreground font-medium block truncate">{r.name}</span>
              <span className="text-[10px] text-muted-foreground">{r.email}</span>
            </div>
          </div>
        ))}
      </div>

      {modalType && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm shadow-2xl">
          <div className="bg-white dark:bg-neutral-900 border border-border rounded-2xl w-[400px] overflow-hidden flex flex-col shadow-xl">
            <div className="p-5 border-b border-border">
              <h3 className="text-sm font-bold text-foreground">
                {modalType === 'decline' ? 'Decline Review' : 'Reschedule Review'}
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                {modalType === 'decline'
                  ? 'Please provide a reason to the host for declining this review.'
                  : 'Please explain why you need to reschedule and propose a new timeline.'}
              </p>
            </div>
            <div className="p-5 flex flex-col gap-4">
              {modalType === 'reschedule' && (
                <input
                  type="date"
                  value={requestedDate}
                  onChange={e => setRequestedDate(e.target.value)}
                  className="w-full bg-muted/30 border border-border rounded-xl px-3 py-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              )}
              <textarea
                value={modalReason}
                onChange={e => setModalReason(e.target.value)}
                placeholder="Type your reason here..."
                className="w-full bg-muted/30 border border-border rounded-xl px-3 py-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary min-h-[100px] resize-none"
              />
              {requestError && <p className="text-[10px] text-red-500">{requestError}</p>}
            </div>
            <div className="p-4 border-t border-border bg-muted/10 flex justify-end gap-2">
              <button
                onClick={() => { setModalType(null); setModalReason(''); setRequestedDate(''); setRequestError(null); }}
                className="px-4 py-2 text-xs font-medium text-muted-foreground hover:bg-muted/50 rounded-lg transition"
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                onClick={handleSubmitRequest}
                disabled={isSubmitting || !modalReason.trim()}
                className="px-4 py-2 text-xs font-medium text-white bg-primary hover:opacity-90 rounded-lg transition disabled:opacity-50"
              >
                {isSubmitting ? 'Sending Request...' : 'Submit Request'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
