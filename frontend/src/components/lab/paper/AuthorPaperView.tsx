'use client';

import { useState } from 'react';
import { ExternalLink, Star, Loader2 } from 'lucide-react';
import { createAuthorSubmissionRequest, updatePaperStatus, recordSubmissionDecision } from '@/lib/api';
import type { AuthorSubmissionRequestOut, ReviewerInfo, PaperOut } from '@/lib/api';

type ReviewerWithCompletion = ReviewerInfo & { reviewComplete?: boolean };

import { PaperStatusType } from './PaperDetailPanel';

type AuthorPaperViewProps = {
  paperId: string;
  overleafUrl: string;
  status: PaperStatusType;
  currentStepId?: string;
  reviewers: ReviewerWithCompletion[];
  authorSubmissionRequest?: AuthorSubmissionRequestOut;
  onPaperUpdated?: (paper: PaperOut) => void;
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

const statusLabels: Record<string, string> = {
  draft: 'Draft',
  waiting: 'Waiting Review',
  reviewing: 'In Review',
  review_done: 'Review Done',
  submitted: 'Submitted',
  accepted: 'Accepted',
  rejected: 'Rejected'
};

function StarRating({
  reviewerId,
  onRate,
}: {
  reviewerId: string;
  onRate: (id: string, v: number) => void;
}) {
  const [hover, setHover] = useState(0);
  const [selected, setSelected] = useState(0);

  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((val) => (
        <button
          key={val}
          onMouseEnter={() => setHover(val)}
          onMouseLeave={() => setHover(0)}
          onClick={() => {
            setSelected(val);
            onRate(reviewerId, val);
          }}
          className="transition-transform hover:scale-110"
        >
          <Star
            size={13}
            className={`transition-colors ${val <= (hover || selected) ? 'fill-amber-400 text-amber-400' : 'text-neutral-300 dark:text-neutral-600'}`}
          />
        </button>
      ))}
    </div>
  );
}

export function AuthorPaperView({ paperId, overleafUrl, status, currentStepId, reviewers, authorSubmissionRequest, onPaperUpdated }: AuthorPaperViewProps) {
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [submitRequestLoading, setSubmitRequestLoading] = useState(false);

  const submissionRequestState = authorSubmissionRequest?.status;
  const canRequestSubmission = status === 'review_done' && currentStepId === 'review_done';

  // Define Author limitations
  const validTransitions: string[] = (() => {
    if (status === 'draft') return ['draft', 'waiting'];
    if (status === 'review_done') return ['review_done', 'reviewing', 'draft'];
    return [status]; // waiting, reviewing, published cannot be changed by Author
  })();

  const handleStatusChange = async (newStatus: PaperStatusType) => {
    if (newStatus === status) return;
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const updated = await updatePaperStatus(paperId, newStatus);
      if (onPaperUpdated) onPaperUpdated(updated);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setLoadingStatus(false);
    }
  };

  const handleRequestHostSubmission = async () => {
    setSubmitRequestLoading(true);
    setStatusError(null);
    try {
      const updated = await createAuthorSubmissionRequest(paperId);
      onPaperUpdated?.(updated);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to request host approval');
    } finally {
      setSubmitRequestLoading(false);
    }
  };

  const handleDecision = async (decision: 'accepted' | 'rejected' | 'change_required') => {
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const updated = await recordSubmissionDecision(paperId, decision);
      onPaperUpdated?.(updated);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to record venue decision');
    } finally {
      setLoadingStatus(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <span className="text-xs font-semibold uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent-foreground dark:to-accent px-3 py-1 rounded-full w-fit border border-primary/20 bg-primary/5">
        Author View
      </span>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium flex items-center gap-2">
          Status {loadingStatus && <Loader2 size={10} className="animate-spin" />}
        </span>
        <select
          value={status}
          onChange={(e) => handleStatusChange(e.target.value as any)}
          disabled={loadingStatus || validTransitions.length === 1}
          className={`font-sans capitalize text-xs font-semibold px-3 py-1.5 rounded-full w-fit outline-none cursor-pointer focus:ring-2 focus:ring-primary/40 appearance-none bg-no-repeat disabled:opacity-75 disabled:cursor-not-allowed transition-colors ${statusConfig[status]}`}
          style={{
            backgroundImage: validTransitions.length > 1 ? `url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22currentColor%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E")` : 'none',
            backgroundPosition: 'right 0.6rem top 50%',
            backgroundSize: '0.55rem auto',
            paddingRight: validTransitions.length > 1 ? '1.75rem' : '0.75rem',
          }}
        >
          {validTransitions.map(v => (
            <option className="bg-white text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100 font-sans" key={v} value={v}>{statusLabels[v]}</option>
          ))}
        </select>
        {statusError && <span className="text-xs text-red-500 mt-0.5">{statusError}</span>}
      </div>

      <a
        href={overleafUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 bg-gradient-to-r from-primary to-accent-foreground dark:to-accent hover:opacity-90 text-white text-xs font-medium px-4 py-2.5 rounded-xl transition-all duration-200 shadow-sm hover:shadow-md"
      >
        <ExternalLink size={13} />
        Open in Overleaf
      </a>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">
          Reviewers
        </span>
        {reviewers.length === 0 ? (
          <p className="text-xs text-neutral-400 dark:text-neutral-600 italic">No reviewers yet</p>
        ) : (
          reviewers.map((r) => (
            <div
              key={r.id}
              className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-xl px-3 py-2.5 flex flex-col gap-2"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-accent-foreground dark:to-accent flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                  {r.avatar}
                </div>
                <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <span className="text-xs text-neutral-900 dark:text-white font-medium block">
                    {r.name}
                  </span>
                  {status === 'draft' ? (
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold px-1 py-0.5 bg-amber-100 dark:bg-amber-900/40 rounded-md w-fit">
                      Suspended (Draft)
                    </span>
                  ) : (
                    <span
                      className={`text-xs ${r.reviewComplete ? 'text-green-600 dark:text-green-400' : 'text-neutral-400'}`}
                    >
                      {r.reviewComplete ? 'Review complete' : 'Pending'}
                    </span>
                  )}
                </div>
              </div>
              {r.reviewComplete ? (
                <div className="flex items-center justify-between border-t border-neutral-100 dark:border-neutral-800 pt-2">
                  <span className="text-xs text-neutral-400">Rate</span>
                  <div className="flex items-center gap-1.5">
                    <StarRating
                      reviewerId={r.id}
                      onRate={(id, v) => setRatings((p) => ({ ...p, [id]: v }))}
                    />
                    {ratings[r.id] && (
                      <span className="text-xs text-amber-500 font-medium">{ratings[r.id]}/5</span>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-neutral-400 dark:text-neutral-600 italic border-t border-neutral-100 dark:border-neutral-800 pt-2">
                  Available after review
                </p>
              )}
            </div>
          ))
        )}
      </div>

      {/* Author Actions */}
      <div className="flex flex-col gap-2 mt-2">
        <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">
          Actions
        </span>
        <div className="flex flex-col gap-2">
          {status === 'review_done' && (
            <>
              {canRequestSubmission && submissionRequestState !== 'pending' && (
                <button
                  onClick={handleRequestHostSubmission}
                  disabled={submitRequestLoading}
                  className="flex items-center justify-center gap-2 bg-gradient-to-r from-green-600 to-green-500 hover:opacity-90 text-white text-xs font-medium px-4 py-2.5 rounded-xl transition-all shadow-sm disabled:opacity-60"
                >
                  {submitRequestLoading ? 'Sending Request...' : 'Request Host Approval For Submission'}
                </button>
              )}
              {canRequestSubmission && submissionRequestState === 'pending' && (
                <p className="text-xs text-blue-600 dark:text-blue-400 font-medium rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 px-3 py-2">
                  Submission request sent to host. Waiting for approval.
                </p>
              )}
              {canRequestSubmission && submissionRequestState === 'rejected' && (
                <p className="text-xs text-red-600 dark:text-red-400 font-medium rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 px-3 py-2">
                  Host rejected the previous submission request. You can request again.
                </p>
              )}
              {!canRequestSubmission && (
                <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/20 px-3 py-2">
                  Submission already handled for this paper.
                </p>
              )}
              <button
                 onClick={() => handleStatusChange('reviewing')}
                 className="flex items-center justify-center gap-2 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs font-medium px-4 py-2.5 rounded-xl transition-all shadow-sm"
              >
                Return to In Progress
              </button>
            </>
          )}

          {status === 'submitted' && (
            <div className="flex flex-col gap-2 p-3 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-xl">
              <span className="text-xs font-bold text-purple-800 dark:text-purple-300">Venue Decision Details</span>
              <p className="text-xs text-purple-700 dark:text-purple-400 mb-1">Log the final outcome received from the venue below.</p>
              <div className="flex gap-2">
                <button onClick={() => handleDecision('accepted')} disabled={loadingStatus} className="flex-1 bg-green-600 hover:bg-green-700 text-white text-[10px] font-semibold py-2 rounded-lg transition disabled:opacity-50">Accept</button>
                <button onClick={() => handleDecision('rejected')} disabled={loadingStatus} className="flex-1 bg-red-600 hover:bg-red-700 text-white text-[10px] font-semibold py-2 rounded-lg transition disabled:opacity-50">Reject</button>
                <button onClick={() => handleDecision('change_required')} disabled={loadingStatus} className="flex-1 bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-semibold py-2 rounded-lg transition disabled:opacity-50">Change Req</button>
              </div>
            </div>
          )}

          {['accepted', 'rejected'].includes(status) && (
            <p className="text-xs text-neutral-400 italic">This paper's venue decision has been recorded and is final.</p>
          )}
          {status === 'draft' && (
            <button
               onClick={() => handleStatusChange('waiting')}
               className="flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-blue-500 hover:opacity-90 text-white text-xs font-medium px-4 py-2.5 rounded-xl transition-all shadow-sm"
            >
              Submit for Review
            </button>
          )}
          {(['waiting', 'reviewing'] as string[]).includes(status) && (
            <p className="text-xs text-neutral-400 italic">Paper will progress automatically.</p>
          )}
        </div>
      </div>
    </div>
  );
}
