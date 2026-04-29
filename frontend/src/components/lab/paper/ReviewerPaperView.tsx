'use client';

import { useState, useEffect } from 'react';
import { ExternalLink, CheckCircle2, XCircle, Clock, ListChecks, UserCheck } from 'lucide-react';
import { markReviewerCompletion, submitReviewerRequest, respondToAssignment } from '@/lib/api';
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
  currentReviewerId?: string;
};

const STATUS_CONFIG: Record<string, string> = {
  draft: 'bg-neutral-200 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300',
  reviewer_assignment: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
  venue_decision: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-400',
  in_review: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
  review_done: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400',
  accepted: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400',
  change_required: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400',
};

type ActionState = 'idle' | 'completed' | 'declined' | 'rescheduled';

const Divider = () => <div className="border-t border-border/60 my-4" />;

export function ReviewerPaperView({
  paperId,
  overleafUrl,
  status,
  reviewers,
  onOpenChecklist,
  checklistOpen,
  requests = [],
  onPaperUpdated,
  currentReviewerId = 'r1',
}: ReviewerPaperViewProps) {
  const myReviewerInfo = reviewers.find(r => r.id === currentReviewerId);
  const isReviewerComplete = Boolean(
    (myReviewerInfo as ReviewerInfo & { review_complete?: boolean; reviewComplete?: boolean } | undefined)
      ?.review_complete ??
      (myReviewerInfo as ReviewerInfo & { review_complete?: boolean; reviewComplete?: boolean } | undefined)
        ?.reviewComplete,
  );
  const [actionState, setActionState] = useState<ActionState>(
    isReviewerComplete ? 'completed' : 'idle',
  );
  useEffect(() => {
    if (isReviewerComplete) {
      setActionState((prev) => (prev === 'idle' ? 'completed' : prev));
    }
  }, [isReviewerComplete]);
  const [modalType, setModalType] = useState<'decline' | 'reschedule' | null>(null);
  const [modalReason, setModalReason] = useState('');
  const [requestedDate, setRequestedDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [respondLoading, setRespondLoading] = useState(false);

  // Find this reviewer's request entry
  const myRequest = requests.find(r => r.reviewer_info.id === currentReviewerId);
  const myRequestStatus = myRequest?.status;
  const hasPendingAssignment = myRequest?.type === 'assignment' && myRequestStatus === 'pending';
  const hasRejectedDeclineRequest = myRequest?.type === 'decline' && myRequestStatus === 'rejected';
  const hasPendingDeclineRequest = myRequest?.type === 'decline' && myRequestStatus === 'pending';
  const canRespondToInvitation = status === 'reviewer_assignment';

  const handleRespondToAssignment = async (accept: boolean) => {
    setRespondLoading(true);
    setRequestError(null);
    try {
      const updated = await respondToAssignment(paperId, currentReviewerId, accept);
      if (!accept) setActionState('declined');
      onPaperUpdated?.(updated);
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'Failed to respond');
    } finally {
      setRespondLoading(false);
    }
  };

  const handleSubmitRequest = async () => {
    if (!modalType || !modalReason.trim()) return;
    if (modalType === 'reschedule' && !requestedDate) {
      setRequestError('Please select a requested new review date.');
      return;
    }
    const myInfo = reviewers.find(r => r.id === currentReviewerId);
    if (modalType === 'reschedule' && requestedDate && myInfo?.deadline) {
      if (requestedDate < myInfo.deadline) {
        setRequestError(`You cannot suggest a date earlier than your current deadline (${myInfo.deadline}).`);
        return;
      }
    }

    setIsSubmitting(true);
    setRequestError(null);
    try {
      const declineFromAssignment =
        modalType === 'decline' &&
        canRespondToInvitation &&
        (hasPendingAssignment || hasRejectedDeclineRequest);

      const updated = declineFromAssignment
        ? await respondToAssignment(paperId, currentReviewerId, false, modalReason.trim())
        : await submitReviewerRequest(
            paperId,
            currentReviewerId,
            modalType,
            modalReason.trim(),
            modalType === 'reschedule' ? requestedDate : undefined,
          );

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

const statusCfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.draft;

  return (
    <div className="flex flex-col gap-5">
      <span className="text-xs font-semibold uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent-foreground dark:to-accent px-3 py-1 rounded-full w-fit border border-primary/20 bg-primary/5">
        Reviewer View
      </span>

      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Status</span>
        <span className={`capitalize text-xs font-semibold px-3 py-1 rounded-full w-fit ${statusCfg}`}>
          {status.replace(/_/g, ' ')}
        </span>
      </div>

      <div className="flex flex-col gap-3">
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

        {/* Stage-specific actions */}
        {status === 'draft' && (
          <div className="p-4 text-center bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl">
            <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">Review Suspended</span>
            <p className="text-[10px] text-amber-700/80 dark:text-amber-400/80 mt-1">This paper is in draft mode.</p>
          </div>
        )}

        {canRespondToInvitation && hasPendingAssignment && (
          <>
            <div className="p-3 rounded-xl bg-cyan-50 dark:bg-cyan-900/20 border border-cyan-200 dark:border-cyan-800">
              <p className="text-xs text-cyan-800 dark:text-cyan-200 font-semibold mb-1 flex items-center gap-1">
                <UserCheck size={12} /> Assignment Request
              </p>
              <p className="text-[10px] text-cyan-700 dark:text-cyan-400">Please accept, decline, or request a new deadline for this assignment.</p>
            </div>
            <button
              onClick={() => handleRespondToAssignment(true)}
              disabled={respondLoading}
              className="flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-green-400 hover:opacity-90 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition disabled:opacity-50"
            >
              <CheckCircle2 size={13} />
              {respondLoading ? 'Accepting...' : 'Accept Assignment'}
            </button>
            <button
              onClick={() => setModalType('decline')}
              disabled={respondLoading}
              className="flex items-center justify-center gap-2 border border-border bg-card hover:bg-muted/60 text-foreground text-xs font-medium px-4 py-2.5 rounded-xl transition disabled:opacity-50"
            >
              <XCircle size={13} className="text-red-500" />
              {respondLoading ? 'Sending...' : 'Request Decline'}
            </button>
            <button
              onClick={() => setModalType('reschedule')}
              disabled={respondLoading}
              className="flex items-center justify-center gap-2 text-xs font-medium px-4 py-2.5 rounded-xl border border-border bg-card hover:bg-muted/60 text-foreground transition-all disabled:opacity-50"
            >
              <Clock size={13} className="text-amber-500" />
              Request Reschedule
            </button>
            {requestError && <p className="text-[10px] text-red-500">{requestError}</p>}
          </>
        )}

        {canRespondToInvitation && hasRejectedDeclineRequest && (
          <>
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
              <p className="text-xs text-amber-800 dark:text-amber-200 font-semibold mb-1">Decline Request Rejected</p>
              <p className="text-[10px] text-amber-700 dark:text-amber-300">Host rejected your decline request. You can accept assignment or submit a new request.</p>
            </div>
            <button
              onClick={() => handleRespondToAssignment(true)}
              disabled={respondLoading}
              className="flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-green-400 hover:opacity-90 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition disabled:opacity-50"
            >
              <CheckCircle2 size={13} />
              {respondLoading ? 'Accepting...' : 'Accept Assignment'}
            </button>
            <button
              onClick={() => setModalType('decline')}
              disabled={respondLoading}
              className="flex items-center justify-center gap-2 border border-border bg-card hover:bg-muted/60 text-foreground text-xs font-medium px-4 py-2.5 rounded-xl transition disabled:opacity-50"
            >
              <XCircle size={13} className="text-red-500" />
              Request Decline Again
            </button>
            <button
              onClick={() => setModalType('reschedule')}
              disabled={respondLoading}
              className="flex items-center justify-center gap-2 text-xs font-medium px-4 py-2.5 rounded-xl border border-border bg-card hover:bg-muted/60 text-foreground transition-all disabled:opacity-50"
            >
              <Clock size={13} className="text-amber-500" />
              Request Reschedule
            </button>
          </>
        )}

        {canRespondToInvitation && hasPendingDeclineRequest && (
          <div className="p-4 text-center bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl">
            <span className="text-xs text-blue-700 dark:text-blue-400 font-medium">Decline Requested</span>
            <p className="text-[10px] text-blue-700/80 dark:text-blue-400/80 mt-1">Waiting for host approval.</p>
          </div>
        )}

        {status === 'venue_decision' && (
          <div className="p-4 text-center bg-violet-50 dark:bg-violet-900/20 border border-violet-200 dark:border-violet-800 rounded-xl">
            <span className="text-xs text-violet-700 dark:text-violet-400 font-medium">Venue Selection in Progress</span>
            <p className="text-[10px] text-violet-700/80 dark:text-violet-400/80 mt-1">The host is selecting the submission venue. Review will begin soon.</p>
          </div>
        )}

        {status === 'in_review' && (
          <>
            {actionState === 'rescheduled' || (myRequest?.type !== 'assignment' && (myRequestStatus === 'pending')) ? (
              <div className="p-4 text-center bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl">
                <span className="text-xs text-blue-700 dark:text-blue-400 font-medium">
                  {myRequest?.type === 'decline' ? 'Decline Requested' : 'Reschedule Requested'}
                </span>
                <p className="text-[10px] text-blue-700/80 dark:text-blue-400/80 mt-1">Waiting for host approval.</p>
              </div>
            ) : actionState === 'completed' ? (
              <>
                <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium border bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800">
                  <CheckCircle2 size={13} /> Review Completed
                </div>
                <button
                  onClick={async () => {
                    try {
                      const updated = await markReviewerCompletion(paperId, currentReviewerId, false);
                      setActionState('idle');
                      onPaperUpdated?.(updated);
                    } catch { /* ignore */ }
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground underline text-center transition"
                >
                  Undo
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={async () => {
                    setCompleteError(null);
                    try {
                      const updated = await markReviewerCompletion(paperId, currentReviewerId, true);
                      setActionState('completed');
                      onPaperUpdated?.(updated);
                    } catch (err) {
                      setCompleteError(err instanceof Error ? err.message : 'Failed to complete review');
                    }
                  }}
                  className="flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-green-400 hover:opacity-90 text-white text-xs font-medium px-4 py-2.5 rounded-xl transition-all shadow-sm"
                >
                  <CheckCircle2 size={13} />
                  Complete Review
                </button>
                <button
                  onClick={() => setModalType('decline')}
                  className="flex items-center justify-center gap-2 text-xs font-medium px-4 py-2.5 rounded-xl border border-border bg-card hover:bg-muted/60 text-foreground transition-all"
                >
                  <XCircle size={13} className="text-red-500" />
                  Decline Review
                </button>
                <button
                  onClick={() => setModalType('reschedule')}
                  className="flex items-center justify-center gap-2 text-xs font-medium px-4 py-2.5 rounded-xl border border-border bg-card hover:bg-muted/60 text-foreground transition-all"
                >
                  <Clock size={13} className="text-amber-500" />
                  Reschedule Review
                </button>
              </>
            )}
            {completeError && <p className="text-[10px] text-red-500">{completeError}</p>}
          </>
        )}

        {(status === 'review_done' || status === 'accepted' || status === 'rejected' || status === 'change_required') && (
          <div className="p-4 text-center bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl">
            <span className="text-xs text-green-700 dark:text-green-400 font-medium">Review Complete</span>
            <p className="text-[10px] text-green-700/80 dark:text-green-400/80 mt-1">Thank you for your contribution to this paper!</p>
          </div>
        )}

        {status === 'in_review' && (
          <>
            <Divider />
            <button
              onClick={onOpenChecklist}
              className={`flex items-center justify-center gap-2 text-xs font-medium px-4 py-2.5 rounded-xl transition-all border ${
                checklistOpen
                  ? 'bg-gradient-to-r from-primary/15 to-accent/10 border-primary/30 text-primary'
                  : 'border-border bg-card hover:bg-muted/60 text-foreground'
              }`}
            >
              <ListChecks size={13} className={checklistOpen ? 'text-primary' : 'text-muted-foreground'} />
              {checklistOpen ? 'Hide Checklist' : 'Review Checklist'}
            </button>
          </>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Reviewers on this paper</span>
        {reviewers.map((r) => (
          <div key={r.id} className="flex items-center gap-2.5 bg-muted/30 border border-border rounded-xl px-3 py-2">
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
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-neutral-900 border border-border rounded-2xl w-[400px] overflow-hidden flex flex-col shadow-xl">
            <div className="p-5 border-b border-border">
              <h3 className="text-sm font-bold text-foreground">
                {modalType === 'decline'
                  ? (canRespondToInvitation ? 'Request Assignment Decline' : 'Decline Review')
                  : 'Reschedule Review'}
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                {modalType === 'decline'
                  ? 'Provide a reason to the host for declining this review.'
                  : 'Explain why you need to reschedule and propose a new timeline.'}
              </p>
            </div>
            <div className="p-5 flex flex-col gap-4">
              {modalType === 'reschedule' && (
                <input
                  type="date" lang="en-US"
                  value={requestedDate}
                  min={reviewers.find(r => r.id === currentReviewerId)?.deadline}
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
                {isSubmitting ? 'Sending...' : 'Submit Request'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
