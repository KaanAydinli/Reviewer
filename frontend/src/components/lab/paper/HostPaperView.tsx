'use client';

import { useRef, useState } from 'react';
import { ExternalLink, UserPlus, X, CheckCircle, Users, ChevronRight, Lock, Loader2 } from 'lucide-react';
import { assignReviewer, unassignReviewer, updatePaperStatus, resolveAuthorSubmissionRequest, resolveReviewerRequest, recordSubmissionDecision } from '@/lib/api';
import type { AuthorSubmissionRequestOut, ReviewerInfo, PaperOut, ReviewerRequestOut } from '@/lib/api';
import { ReviewerProfilePanel } from './ReviewerProfilePanel';

const Divider = () => <div className="border-t border-border/60 my-4" />;

import { PaperStatusType } from './PaperDetailPanel';


type HostPaperViewProps = {
  paperId: string;
  overleafUrl: string;
  status: PaperStatusType;
  reviewers: ReviewerInfo[];
  authors: string[];
  declinedReviewers?: ReviewerInfo[];
  requests?: ReviewerRequestOut[];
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

// Map a reviewer name to an id for demo purposes
// (in a real app, you'd pick from a member list with real IDs)
const DEMO_MEMBER_MAP: Record<string, string> = {
  'Emma Wilson': 'r1',
  'James Taylor': 'r2',
  'Sarah Lee': 'r3',
  'Michael Park': 'r4',
};

export function HostPaperView({
  paperId,
  overleafUrl,
  status,
  reviewers: initialReviewers,
  authors,
  declinedReviewers = [],
  requests = [],
  authorSubmissionRequest,
  onPaperUpdated,
}: HostPaperViewProps) {
  const todayLocalStr = (() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  })();

  const [reviewers, setReviewers] = useState<ReviewerInfo[]>(initialReviewers);
  const [showAssign, setShowAssign] = useState(false);
  const [newReviewer, setNewReviewer] = useState('');
  const [newDeadline, setNewDeadline] = useState('');
  const [showReviewerSuggestions, setShowReviewerSuggestions] = useState(false);
  const [flash, setFlash] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedReviewer, setSelectedReviewer] = useState<ReviewerInfo | null>(null);
  const deadlineInputRef = useRef<HTMLInputElement>(null);

  const [loadingStatus, setLoadingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const handleAssign = async (overrideName?: string) => {
    const name = overrideName || newReviewer.trim();
    if (!name) return;
    if (!newDeadline) {
      setError('Please select a review deadline date.');
      return;
    }
    if (newDeadline < todayLocalStr) {
      setError('Review deadline cannot be earlier than today.');
      return;
    }

    const reviewerId = DEMO_MEMBER_MAP[name];
    if (!reviewerId) {
      setError(`No member found for "${name}". Try: Emma Wilson, James Taylor, Sarah Lee, Michael Park`);
      return;
    }

    if (declinedReviewers.some(r => r.id === reviewerId)) {
      const confirmAssign = window.confirm(`${name} previously requested to decline reviewing this paper and was approved. Are you sure you want to re-assign them?`);
      if (!confirmAssign) {
        setNewReviewer('');
        return;
      }
    }

    setLoading(true);
    setError(null);
    try {
      const updated = await assignReviewer(paperId, reviewerId, newDeadline);
      setReviewers(updated.reviewers);
      onPaperUpdated?.(updated);
      setNewReviewer('');
      setNewDeadline('');
      setShowReviewerSuggestions(false);
      setShowAssign(false);
      setFlash(true);
      setTimeout(() => setFlash(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign reviewer');
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async (reviewer: ReviewerInfo) => {
    setLoading(true);
    setError(null);
    try {
      const updated = await unassignReviewer(paperId, reviewer.id);
      setReviewers(updated.reviewers);
      onPaperUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove reviewer');
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (newStatus: 'draft' | 'waiting' | 'reviewing' | 'review_done' | 'submitted' | 'accepted' | 'rejected') => {
    if (newStatus === status) return;
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const updated = await updatePaperStatus(paperId, newStatus);
      if (onPaperUpdated) onPaperUpdated(updated);
      // Status update triggers parent re-render naturally.
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setLoadingStatus(false);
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

  const handleResolveRequest = async (reviewerId: string, accept: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const updated = await resolveReviewerRequest(paperId, reviewerId, accept);
      setReviewers(updated.reviewers);
      onPaperUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve request');
    } finally {
      setLoading(false);
    }
  };

  const handleResolveSubmissionRequest = async (accept: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const updated = await resolveAuthorSubmissionRequest(paperId, accept);
      setReviewers(updated.reviewers);
      onPaperUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve submission request');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <span className="text-xs font-semibold uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent-foreground dark:to-accent px-3 py-1 rounded-full w-fit border border-primary/20 bg-primary/5">
        Host View
      </span>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium flex items-center gap-2">
          Status {loadingStatus && <Loader2 size={10} className="animate-spin" />}
        </span>
        <select
          value={status}
          onChange={(e) => handleStatusChange(e.target.value as any)}
          disabled={loadingStatus}
          className={`font-sans capitalize text-xs font-semibold px-3 py-1.5 rounded-full w-fit outline-none cursor-pointer focus:ring-2 focus:ring-primary/40 appearance-none bg-no-repeat disabled:opacity-50 transition-colors ${statusConfig[status]}`}
          style={{
            backgroundImage: `url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22currentColor%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E")`,
            backgroundPosition: 'right 0.6rem top 50%',
            backgroundSize: '0.55rem auto',
            paddingRight: '1.75rem',
          }}
        >
          <option className="bg-white text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100 font-sans" value="draft">Draft</option>
          <option className="bg-white text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100 font-sans" value="waiting">Waiting Review</option>
          <option className="bg-white text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100 font-sans" value="reviewing">In Review</option>
          <option className="bg-white text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100 font-sans" value="review_done">Review Done</option>
          <option className="bg-white text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100 font-sans" value="submitted">Submitted</option>
          <option className="bg-white text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100 font-sans" value="accepted" disabled>Accepted</option>
          <option className="bg-white text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100 font-sans" value="rejected" disabled>Rejected</option>
        </select>
        {statusError && <span className="text-xs text-red-500 mt-0.5">{statusError}</span>}
      </div>

      {status === 'submitted' && (
        <div className="flex flex-col gap-2 p-3 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-xl">
          <span className="text-xs font-bold text-purple-800 dark:text-purple-300">Venue Decision Details</span>
          <p className="text-xs text-purple-700 dark:text-purple-400 mb-1">Log the final outcome received from the venue below.</p>
          <div className="flex gap-2">
            <button onClick={() => handleDecision('accepted')} disabled={loadingStatus} className="flex-1 bg-green-600 hover:bg-green-700 text-white text-xs font-semibold py-2 rounded-lg transition disabled:opacity-50">Accept</button>
            <button onClick={() => handleDecision('rejected')} disabled={loadingStatus} className="flex-1 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold py-2 rounded-lg transition disabled:opacity-50">Reject</button>
            <button onClick={() => handleDecision('change_required')} disabled={loadingStatus} className="flex-1 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold py-2 rounded-lg transition disabled:opacity-50">Change Req</button>
          </div>
        </div>
      )}

      {/* Reviewer count badge */}
      <div
        className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border bg-muted/30"
      >
        <Users size={13} className="text-primary flex-shrink-0" />
        <span className="text-xs font-semibold text-foreground">
          {reviewers.length} Reviewer{reviewers.length !== 1 ? 's' : ''} assigned
        </span>
      </div>

      <div className="flex flex-col gap-2.5">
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

        {status === 'draft' ? (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400">
            <Lock size={13} className="flex-shrink-0" />
            <p className="text-xs leading-relaxed">
              <span className="font-semibold">Draft paper</span> — reviewers cannot be assigned until the paper is moved to reviewing.
            </p>
          </div>
        ) : ['accepted', 'rejected'].includes(status) ? (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400">
            <Lock size={13} className="flex-shrink-0" />
            <p className="text-xs leading-relaxed">
              <span className="font-semibold">Outcome Saved</span> — reviewer assignments are locked.
            </p>
          </div>
        ) : (
          <>
            <button
              onClick={() => {
                setShowAssign((v) => {
                  const next = !v;
                  setShowReviewerSuggestions(next);
                  return next;
                });
              }}
              disabled={loading}
              className="flex items-center justify-center gap-2 border border-border bg-card hover:bg-muted/60 text-foreground text-xs font-medium px-4 py-2.5 rounded-xl transition-all duration-200 disabled:opacity-50"
            >
              <UserPlus size={13} />
              Assign Reviewer
            </button>

            {showAssign && (
              <div className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-2xl p-3.5 flex flex-col gap-2.5">
                <div className="relative">
                  <input
                    value={newReviewer}
                    onChange={(e) => {
                      setNewReviewer(e.target.value);
                      setShowReviewerSuggestions(true);
                    }}
                    onFocus={() => {
                      setShowReviewerSuggestions(true);
                    }}
                    onBlur={() => {
                      // Let suggestion click run first.
                      setTimeout(() => setShowReviewerSuggestions(false), 120);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        setShowReviewerSuggestions(false);
                        deadlineInputRef.current?.focus();
                      }
                    }}
                    placeholder="Reviewer name (e.g. Emma)..."
                    className="w-full bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-600 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                  />
                  {showAssign && showReviewerSuggestions && (
                    <div className="absolute z-10 w-full mt-1 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl shadow-lg max-h-40 overflow-y-auto">
                      {Object.keys(DEMO_MEMBER_MAP)
                        .filter((n) => 
                          (newReviewer.trim() === '' || n.toLowerCase().includes(newReviewer.toLowerCase())) && 
                          !reviewers.some(r => r.id === DEMO_MEMBER_MAP[n]) &&
                          !authors.includes(n)
                        )
                        .map((n) => (
                          <div
                            key={n}
                            className="px-3 py-2.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-primary/10 hover:text-primary cursor-pointer transition-colors"
                            onClick={() => {
                              setNewReviewer(n);
                              setShowReviewerSuggestions(false);
                              deadlineInputRef.current?.focus();
                            }}
                          >
                            {n}
                          </div>
                        ))}
                    </div>
                  )}
                </div>
                <input
                  ref={deadlineInputRef}
                  type="date"
                  min={todayLocalStr}
                  value={newDeadline}
                  onChange={(e) => setNewDeadline(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      (e.currentTarget as HTMLInputElement).blur();
                    }
                  }}
                  className="w-full bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-600 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => handleAssign()}
                    disabled={loading || !newDeadline}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition disabled:opacity-50"
                  >
                    {loading ? 'Assigning...' : 'Assign'}
                  </button>
                  <button
                    onClick={() => { setShowAssign(false); setError(null); setNewDeadline(''); }}
                    className="px-3 py-1.5 rounded-lg bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 dark:hover:bg-neutral-600 text-neutral-700 dark:text-neutral-200 text-xs transition"
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs text-red-500 dark:text-red-400">{error}</p>
            )}

            {flash && (
              <div className="flex items-center gap-2 text-green-600 dark:text-green-400 text-xs">
                <CheckCircle size={13} /> Reviewer assigned
              </div>
            )}

            {authorSubmissionRequest?.status === 'pending' && (
              <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/20 p-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Author Submission Request
                </span>
                <p className="text-xs text-emerald-800 dark:text-emerald-200">
                  {authorSubmissionRequest.requested_by_name} requested approval to move this paper to Paper Submitted.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleResolveSubmissionRequest(true)}
                    disabled={loading}
                    className="flex-1 text-[10px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 py-1.5 rounded-lg transition disabled:opacity-50"
                  >
                    Approve & Submit
                  </button>
                  <button
                    onClick={() => handleResolveSubmissionRequest(false)}
                    disabled={loading}
                    className="flex-1 text-[10px] font-semibold text-neutral-600 dark:text-neutral-300 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 py-1.5 rounded-lg transition disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">
          Reviewers
        </span>
        {reviewers.length === 0 ? (
          <p className="text-xs text-neutral-400 dark:text-neutral-600 italic">None assigned yet</p>
        ) : (
          reviewers.map((r) => {
            const activeReq = requests?.find(req => req.reviewer_info.id === r.id && req.status === 'pending');

            return (
              <div key={r.id} className="flex flex-col gap-1.5">
                <div
                  className="group flex items-center gap-2.5 bg-muted/30 border border-border rounded-xl px-3 py-2 hover:border-primary/40 hover:bg-muted/50 transition-colors cursor-pointer"
                  onClick={() => setSelectedReviewer(r)}
                  title="Click to view profile"
                >
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-accent-foreground dark:to-accent flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                    {r.avatar}
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-xs text-foreground font-medium block truncate">{r.name}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {status === 'draft' ? (
                        <span className="text-amber-600 dark:text-amber-400 font-semibold px-1 py-0.5 bg-amber-100 dark:bg-amber-900/40 rounded-md">Suspended (Draft)</span>
                      ) : (
                        r.email
                      )}
                    </span>
                  </div>
                  <ChevronRight size={12} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
                  {status !== 'accepted' && status !== 'rejected' && (
                    <button
                      onClick={(e) => { e.stopPropagation(); handleRemove(r); }}
                      disabled={loading}
                      className="text-muted-foreground hover:text-red-500 transition-colors p-0.5 rounded disabled:opacity-50"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {activeReq && (
                  <div className="flex flex-col gap-2 ml-4 p-3 bg-blue-50/50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800/40 rounded-xl relative">
                    <div className="absolute -left-3 top-[-8px] bottom-6 w-px bg-border/60" />
                    <div className="absolute -left-3 bottom-6 w-3 h-px bg-border/60" />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                      Requests to {activeReq.type === 'decline' ? 'Decline' : 'Reschedule'}
                    </span>
                    <p className="text-xs text-foreground bg-white dark:bg-black/20 p-2 rounded-lg border border-border/50 text-wrap whitespace-pre-wrap">
                      {activeReq.reason}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      <button
                        onClick={() => handleResolveRequest(r.id, true)}
                        disabled={loading}
                        className="flex-1 text-[10px] font-semibold text-white bg-blue-600 hover:bg-blue-700 py-1.5 rounded-lg transition disabled:opacity-50"
                      >
                        Accept
                      </button>
                      <button
                        onClick={() => handleResolveRequest(r.id, false)}
                        disabled={loading}
                        className="flex-1 text-[10px] font-semibold text-neutral-600 dark:text-neutral-300 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 py-1.5 rounded-lg transition disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Reviewer profile drawer */}
      <ReviewerProfilePanel
        reviewer={selectedReviewer}
        onClose={() => setSelectedReviewer(null)}
      />
    </div>
  );
}
