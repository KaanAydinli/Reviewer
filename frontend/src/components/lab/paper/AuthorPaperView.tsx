'use client';

import { useState, useRef } from 'react';
import { ExternalLink, Star, CheckCircle, Clock, Trophy, XCircle, RefreshCw, UserPlus, AlertCircle } from 'lucide-react';
import type { ReviewerInfo, PaperOut, AuthorSubmissionRequestOut, ReviewerRequestOut, PastRoundInfo } from '@/lib/api';
import { assignReviewer } from '@/lib/api';
import { VenueSelector } from '@/components/venues/VenueSelector';
import { PaperStatusType } from './PaperDetailPanel';

type AuthorPaperViewProps = {
  paperId: string;
  overleafUrl: string;
  status: PaperStatusType;
  reviewers: ReviewerInfo[];
  authorSubmissionRequest?: AuthorSubmissionRequestOut;
  requests?: ReviewerRequestOut[];
  onPaperUpdated?: (paper: PaperOut) => void;
  venueId?: number | null;
  members?: { name: string; user_id: string; email?: string }[];
  authorIds?: string[];
  authors?: string[];
  deadlineDate?: string;
  responseDeadline?: string;
  pastRoundReviewers?: PastRoundInfo[];
};

const STATUS_CONFIG: Record<PaperStatusType, { label: string; color: string }> = {
  reviewer_assignment: { label: 'Reviewer Assignment', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400' },
  venue_decision: { label: 'Venue Decision', color: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-400' },
  in_review: { label: 'In Review', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400' },
  review_done: { label: 'Review Done', color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400' },
  accepted: { label: 'Accepted', color: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400' },
  rejected: { label: 'Rejected', color: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400' },
  change_required: { label: 'Change Required', color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400' },
};

const STAGE_MESSAGES: Partial<Record<PaperStatusType, string>> = {
  reviewer_assignment: 'The host is assigning reviewers for your paper.',
  venue_decision: 'Reviewers have been confirmed. The host is selecting the submission venue.',
  in_review: 'Your paper is currently being reviewed.',
  review_done: 'All reviewers have completed their reviews. Awaiting the host\'s decision.',
};

function StarRating({ reviewerId, onRate }: { reviewerId: string; onRate: (id: string, v: number) => void }) {
  const [hover, setHover] = useState(0);
  const [selected, setSelected] = useState(0);

  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((val) => (
        <button
          key={val}
          onMouseEnter={() => setHover(val)}
          onMouseLeave={() => setHover(0)}
          onClick={() => { setSelected(val); onRate(reviewerId, val); }}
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

export function AuthorPaperView({
  paperId,
  overleafUrl,
  status,
  reviewers,
  requests = [],
  onPaperUpdated,
  venueId: initialVenueId = null,
  members = [],
  authorIds = [],
  authors = [],
  deadlineDate,
  responseDeadline,
  pastRoundReviewers = [],
}: AuthorPaperViewProps) {
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [venueId, setVenueId] = useState<number | null>(initialVenueId);
  const [showAssign, setShowAssign] = useState(false);
  const [newReviewer, setNewReviewer] = useState('');
  const [newDeadline, setNewDeadline] = useState('');
  const [newResponseDeadline, setNewResponseDeadline] = useState(responseDeadline || '');
  const [showReviewerSuggestions, setShowReviewerSuggestions] = useState(false);
  const [loadingAssign, setLoadingAssign] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);
  const deadlineInputRef = useRef<HTMLInputElement>(null);
  const responseInputRef = useRef<HTMLInputElement>(null);
  const statusCfg = STATUS_CONFIG[status];
  const stageMessage = STAGE_MESSAGES[status];
  const todayLocalStr = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  })();
  const assignmentRequestsByReviewerId = new Map(
    requests
      .filter((r) => r.type === 'assignment')
      .map((r) => [r.reviewer_info.id, r.status] as const)
  );
  const approvedReviewers = reviewers.filter((r) => {
    const status = assignmentRequestsByReviewerId.get(r.id);
    return !status || status === 'approved';
  });

  const handleAssign = async (overrideName?: string) => {
    const name = overrideName || newReviewer.trim();
    if (!name || !newDeadline) {
      setAssignError('Please select a reviewer and a review deadline.');
      return;
    }
    const effectiveResponseDeadline = responseDeadline || newResponseDeadline;
    if (!effectiveResponseDeadline) {
      setAssignError('Please set a response deadline before assigning reviewers.');
      return;
    }
    const member = members.find(m => m.name === name);
    const reviewerId = member?.user_id;
    if (!reviewerId) {
      setAssignError(`No member found for "${name}".`);
      return;
    }
    setLoadingAssign(true);
    setAssignError(null);
    try {
      const updated = await assignReviewer(paperId, reviewerId, newDeadline, effectiveResponseDeadline);
      onPaperUpdated?.(updated);
      setNewReviewer('');
      setNewDeadline('');
      setNewResponseDeadline('');
      setShowReviewerSuggestions(false);
      setShowAssign(false);
    } catch (err) {
      setAssignError(err instanceof Error ? err.message : 'Failed to assign reviewer');
    } finally {
      setLoadingAssign(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <span className="text-xs font-semibold uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent-foreground dark:to-accent px-3 py-1 rounded-full w-fit border border-primary/20 bg-primary/5">
        Author View
      </span>

      {/* Status badge */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">Status</span>
        <span className={`text-xs font-semibold px-3 py-1.5 rounded-full w-fit ${statusCfg.color}`}>
          {statusCfg.label}
        </span>
      </div>

      {/* Stage message / venue selection */}
      {status === 'venue_decision' ? (
        <div className="flex flex-col gap-2">
          <div className="p-3 rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-900/20">
            <p className="text-xs font-semibold text-violet-800 dark:text-violet-200 mb-1">Select venue for submission</p>
            <p className="text-[10px] text-violet-700 dark:text-violet-400">Choose an existing venue or create a new one.</p>
          </div>
          <VenueSelector
            paperId={paperId}
            selectedVenueId={venueId}
            onVenueSelected={(updated) => {
              setVenueId(updated.venue_id ?? null);
              onPaperUpdated?.(updated);
            }}
          />
        </div>
      ) : stageMessage ? (
        <div className="flex items-start gap-2 px-3 py-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl">
          <Clock size={13} className="text-neutral-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">{stageMessage}</p>
        </div>
      ) : null}

      {status === 'reviewer_assignment' && (
        <div className="flex flex-col gap-3">
          {!deadlineDate ? (
            <div className="flex items-start gap-2 px-3 py-2.5 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl">
              <AlertCircle size={13} className="text-amber-500 mt-0.5" />
              <p className="text-xs text-amber-700 dark:text-amber-300">Paper deadline is required before assigning reviewers. Ask the host to set it.</p>
            </div>
          ) : (
            <>
              <button
                onClick={() => setShowAssign(v => !v)}
                className="flex items-center justify-center gap-2 border border-border bg-card hover:bg-muted/60 text-foreground text-xs font-medium px-4 py-2.5 rounded-xl transition"
              >
                <UserPlus size={13} /> Assign Reviewer
              </button>
              {showAssign && (
                <div className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-2xl p-3.5 flex flex-col gap-2.5">
                  {!responseDeadline && (
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] text-muted-foreground font-medium">Response Deadline</label>
                      <input
                        ref={responseInputRef}
                        type="date" lang="en-US"
                        min={todayLocalStr}
                        max={deadlineDate}
                        value={newResponseDeadline}
                        onChange={e => setNewResponseDeadline(e.target.value)}
                        className="w-full bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-600 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                      />
                    </div>
                  )}
                  <div className="relative">
                    <input
                      value={newReviewer}
                      onChange={e => { setNewReviewer(e.target.value); setShowReviewerSuggestions(true); }}
                      onFocus={() => setShowReviewerSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowReviewerSuggestions(false), 120)}
                      placeholder="Reviewer name..."
                      className="w-full bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-600 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                    />
                    {showReviewerSuggestions && (
                      <div className="absolute z-10 w-full mt-1 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl shadow-lg max-h-40 overflow-y-auto">
                        {members
                          .filter(m =>
                            (newReviewer.trim() === '' || m.name.toLowerCase().includes(newReviewer.toLowerCase())) &&
                            !reviewers.some(r => r.id === m.user_id) &&
                            !authorIds.includes(m.user_id) &&
                            !authors.includes(m.name)
                          )
                          .map(m => (
                            <div
                              key={m.user_id}
                              className="px-3 py-2.5 flex flex-col gap-0.5 hover:bg-primary/10 cursor-pointer transition-colors"
                              onClick={() => { setNewReviewer(m.name); setShowReviewerSuggestions(false); deadlineInputRef.current?.focus(); }}
                            >
                              <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">{m.name}</span>
                              {m.email && <span className="text-[10px] text-neutral-500 dark:text-neutral-400">{m.email}</span>}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] text-muted-foreground font-medium">Review Deadline</label>
                    <input
                      ref={deadlineInputRef}
                      type="date" lang="en-US"
                      min={responseDeadline || todayLocalStr}
                      max={deadlineDate}
                      value={newDeadline}
                      onChange={e => setNewDeadline(e.target.value)}
                      className="w-full bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-600 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleAssign()}
                      disabled={loadingAssign || !newDeadline}
                      className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition disabled:opacity-50"
                    >
                      {loadingAssign ? 'Assigning...' : 'Assign'}
                    </button>
                    <button
                      onClick={() => { setShowAssign(false); setAssignError(null); }}
                      className="px-3 py-1.5 rounded-lg bg-neutral-200 dark:bg-neutral-700 text-xs transition hover:bg-neutral-300"
                    >
                      <XCircle size={12} />
                    </button>
                  </div>
                  {assignError && <p className="text-[10px] text-red-500">{assignError}</p>}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Outcome banners */}
      {status === 'accepted' && (
        <div className="flex items-center gap-3 px-4 py-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl">
          <Trophy size={18} className="text-green-600 dark:text-green-400 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-green-800 dark:text-green-300">Paper Accepted!</p>
            <p className="text-xs text-green-700 dark:text-green-400 mt-0.5">Congratulations — your paper has been accepted for publication.</p>
          </div>
        </div>
      )}
      {status === 'rejected' && (
        <div className="flex items-center gap-3 px-4 py-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl">
          <XCircle size={18} className="text-red-500 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-red-800 dark:text-red-300">Paper Rejected</p>
            <p className="text-xs text-red-700 dark:text-red-400 mt-0.5">The venue has declined this submission. A new round may be started.</p>
          </div>
        </div>
      )}
      {status === 'change_required' && (
        <div className="flex items-center gap-3 px-4 py-3 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-xl">
          <RefreshCw size={16} className="text-orange-600 dark:text-orange-400 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-orange-800 dark:text-orange-300">Changes Required</p>
            <p className="text-xs text-orange-700 dark:text-orange-400 mt-0.5">Revisions are needed. Update your paper in Overleaf and wait for the host to start the next round.</p>
          </div>
        </div>
      )}

      {/* Overleaf link */}
      <a
        href={overleafUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 bg-gradient-to-r from-primary to-accent-foreground dark:to-accent hover:opacity-90 text-white text-xs font-medium px-4 py-2.5 rounded-xl transition-all duration-200 shadow-sm hover:shadow-md"
      >
        <ExternalLink size={13} />
        Open in Overleaf
      </a>

      {/* Reviewers */}
      <div className="flex flex-col gap-2">
        <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">
          Reviewers
        </span>
        {approvedReviewers.length === 0 ? (
          <p className="text-xs text-neutral-400 dark:text-neutral-600 italic">No reviewers assigned yet</p>
        ) : (
          approvedReviewers.map((r) => (
            <div
              key={r.id}
              className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-xl px-3 py-2.5 flex flex-col gap-2"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-accent-foreground dark:to-accent flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                  {r.avatar}
                </div>
                <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <span className="text-xs text-neutral-900 dark:text-white font-medium block">{r.name}</span>
                  {r.review_complete ? (
                    <span className="text-[10px] text-green-600 dark:text-green-400 font-semibold flex items-center gap-1">
                      <CheckCircle size={10} /> Review complete
                    </span>
                  ) : (
                    <span className="text-[10px] text-neutral-400">Pending review</span>
                  )}
                </div>
              </div>
              {r.review_complete && (
                <div className="flex items-center justify-between border-t border-neutral-100 dark:border-neutral-800 pt-2">
                  <span className="text-xs text-neutral-400">Rate this reviewer</span>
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
              )}
            </div>
          ))
        )}
      </div>

      {pastRoundReviewers.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">
            Past Round Reviewers
          </span>
          {pastRoundReviewers.map((pr) => (
            <div key={pr.round} className="flex flex-col gap-1">
              <span className="text-[10px] font-semibold text-muted-foreground">Round {pr.round}</span>
              <div className="flex flex-wrap gap-1.5">
                {pr.reviewers.map((r) => (
                  <div key={r.id} className="flex items-center gap-1.5 bg-muted/40 border border-border rounded-lg px-2 py-1">
                    <div className="w-5 h-5 rounded-full bg-muted flex items-center justify-center text-[9px] font-bold text-muted-foreground">{r.avatar}</div>
                    <span className="text-[10px] text-muted-foreground">{r.name}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
