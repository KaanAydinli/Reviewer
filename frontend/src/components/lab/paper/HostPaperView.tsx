'use client';

import { useRef, useState, useEffect } from 'react';
import { ExternalLink, UserPlus, X, CheckCircle, Users, ChevronRight, Loader2, RotateCcw, Send, Clock, Trophy, AlertCircle } from 'lucide-react';
import { assignReviewer, unassignReviewer, updatePaperStatus, resolveReviewerRequest, recordRoundOutcome, startNewRound, setResponseDeadline, createCalendarEvent, getPaper, triggerAiReview, triggerFormatCheck, triggerReferenceCheck } from '@/lib/api';
import { VenueSelector } from '@/components/venues/VenueSelector';
import type { AuthorSubmissionRequestOut, ReviewerInfo, PaperOut, ReviewerRequestOut, PastRoundInfo, PaperStatus, ReviewDoneChecklist } from '@/lib/api';
import { ReviewerProfilePanel } from './ReviewerProfilePanel';
import { PaperStatusType } from './PaperDetailPanel';

const Divider = () => <div className="border-t border-border/60 my-4" />;

type HostPaperViewProps = {
  paperId: string;
  overleafUrl: string;
  status: PaperStatusType;
  reviewers: ReviewerInfo[];
  authors: string[];
  declinedReviewers?: ReviewerInfo[];
  requests?: ReviewerRequestOut[];
  authorSubmissionRequest?: AuthorSubmissionRequestOut;
  responseDeadline?: string;
  round?: number;
  pastRoundReviewers?: PastRoundInfo[];
  onPaperUpdated?: (paper: PaperOut) => void;
  members?: { name: string; user_id: string; email?: string }[];
  deadlineDate?: string;
  paperTitle?: string;
  venueId?: number | null;
  reviewDoneChecklist?: ReviewDoneChecklist;
  labId?: string;
};

const STATUS_LABELS: Record<string, string> = {
  reviewer_assignment: 'Reviewer Assignment',
  venue_decision: 'Venue Decision',
  in_review: 'In Review',
  review_done: 'Review Done',
  accepted: 'Accepted',
  rejected: 'Rejected',
  change_required: 'Change Required',
};

const STATUS_COLORS: Record<string, string> = {
  reviewer_assignment: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
  venue_decision: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-400',
  in_review: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
  review_done: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400',
  accepted: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400',
  change_required: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400',
};

const STAGES: PaperStatus[] = [
  'reviewer_assignment',
  'venue_decision',
  'in_review',
  'review_done',
];

export function HostPaperView({
  paperId,
  overleafUrl,
  status,
  reviewers: initialReviewers,
  authors,
  declinedReviewers = [],
  requests = [],
  responseDeadline: initialResponseDeadline,
  round = 1,
  pastRoundReviewers = [],
  onPaperUpdated,
  members = [],
  deadlineDate,
  paperTitle = '',
  venueId: initialVenueId = null,
  reviewDoneChecklist,
  labId,
}: HostPaperViewProps) {
  const todayLocalStr = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  })();

  const [reviewers, setReviewers] = useState<ReviewerInfo[]>(initialReviewers);
  const [responseDeadline, setResponseDeadlineState] = useState(initialResponseDeadline || '');
  const [paperDeadlineInput, setPaperDeadlineInput] = useState('');
  const [showAssign, setShowAssign] = useState(false);
  const [newReviewer, setNewReviewer] = useState('');
  const [newDeadline, setNewDeadline] = useState('');
  const [showReviewerSuggestions, setShowReviewerSuggestions] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const [selectedReviewer, setSelectedReviewer] = useState<ReviewerInfo | null>(null);
  const [venueId, setVenueId] = useState<number | null>(initialVenueId);
  const [loadingOutcome, setLoadingOutcome] = useState(false);
  const [loadingNewRound, setLoadingNewRound] = useState(false);
  const [loadingStage, setLoadingStage] = useState(false);
  const [loadingAiReview, setLoadingAiReview] = useState(false);
  const [loadingFormatCheck, setLoadingFormatCheck] = useState(false);
  const [loadingReferenceCheck, setLoadingReferenceCheck] = useState(false);
  const deadlineInputRef = useRef<HTMLInputElement>(null);
  const responseDeadlineRef = useRef<HTMLInputElement>(null);

  // Sync local deadline input with prop when the component mounts or prop changes
  useEffect(() => {
    if (deadlineDate) setPaperDeadlineInput(deadlineDate);
  }, [deadlineDate]);

  const stageIdx = STAGES.indexOf(status as PaperStatus);
  const isTerminal = status === 'accepted' || status === 'rejected' || status === 'change_required';
  const pendingRequests = requests.filter(r => r.status === 'pending');
  const requestByReviewerId = new Map(
    requests.map((r) => [r.reviewer_info.id, r] as const)
  );
  const assignmentRequests = requests.filter((r) => r.type === 'assignment');
  const assignmentRequestsByReviewerId = new Map(
    assignmentRequests.map((r) => [r.reviewer_info.id, r.status] as const)
  );
  const acceptedReviewers = reviewers.filter((r) => {
    const assignmentStatus = assignmentRequestsByReviewerId.get(r.id);
    return !assignmentStatus || assignmentStatus === 'accepted' || assignmentStatus === 'approved';
  });
  const approvedReviewers = reviewers.filter((r) => {
    const assignmentStatus = assignmentRequestsByReviewerId.get(r.id);
    return !assignmentStatus || assignmentStatus === 'approved';
  });
  const pendingInvitationReviewers = reviewers.filter((r) => {
    const assignmentStatus = assignmentRequestsByReviewerId.get(r.id);
    return assignmentStatus === 'pending';
  });
  const acceptedPendingApproval = assignmentRequests.filter((r) => r.status === 'accepted');
  const allResponsesReceived = reviewers.length > 0 && reviewers.every((r) => {
    const req = requestByReviewerId.get(r.id);
    return req && req.status !== 'pending';
  });
  const anyAccepted = assignmentRequests.some((r) => r.status === 'accepted' || r.status === 'approved');
  const canProceedToVenue = allResponsesReceived && anyAccepted && acceptedPendingApproval.length === 0;

  const handleAssign = async (overrideName?: string) => {
    const name = overrideName || newReviewer.trim();
    if (!name || !newDeadline) {
      setError('Please select a reviewer and a review deadline.');
      return;
    }
    if (!responseDeadline) {
      setError('Please set a response deadline before assigning reviewers.');
      return;
    }
    const member = members.find(m => m.name === name);
    const reviewerId = member?.user_id;
    if (!reviewerId) {
      setError(`No member found for "${name}".`);
      return;
    }
    if (declinedReviewers.some(r => r.id === reviewerId)) {
      if (!window.confirm(`${name} previously declined this paper. Re-assign anyway?`)) {
        setNewReviewer('');
        return;
      }
    }
    setLoading(true);
    setError(null);
    try {
      const updated = await assignReviewer(paperId, reviewerId, newDeadline, responseDeadline);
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

  const handleAdvanceStage = async (targetStatus: PaperStatus) => {
    // Prevent advancing to in_review without a venue selected
    if (targetStatus === 'in_review' && !venueId) {
      setError('Please select a venue before confirming review start.');
      return;
    }

    setLoadingStage(true);
    setError(null);
    try {
      const updated = await updatePaperStatus(paperId, targetStatus);
      onPaperUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update stage');
    } finally {
      setLoadingStage(false);
    }
  };

  const handleSaveResponseDeadline = async () => {
    if (!responseDeadline) return;
    if (deadlineDate && responseDeadline > deadlineDate) {
      setError(`Response deadline (${responseDeadline}) cannot be after the paper deadline (${deadlineDate}).`);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const updated = await setResponseDeadline(paperId, responseDeadline);
      onPaperUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save response deadline');
    } finally {
      setLoading(false);
    }
  };

  const handleOutcome = async (decision: 'accepted' | 'rejected' | 'change_required') => {
    setLoadingOutcome(true);
    setError(null);
    try {
      const updated = await recordRoundOutcome(paperId, decision);
      onPaperUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record outcome');
    } finally {
      setLoadingOutcome(false);
    }
  };

  const handleAiReview = async () => {
    setLoadingAiReview(true);
    setError(null);
    try {
      const updated = await triggerAiReview(paperId);
      onPaperUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to trigger AI review');
    } finally {
      setLoadingAiReview(false);
    }
  };

  const handleFormatCheck = async () => {
    setLoadingFormatCheck(true);
    setError(null);
    try {
      const updated = await triggerFormatCheck(paperId);
      onPaperUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run format check');
    } finally {
      setLoadingFormatCheck(false);
    }
  };

  const handleReferenceCheck = async () => {
    setLoadingReferenceCheck(true);
    setError(null);
    try {
      const updated = await triggerReferenceCheck(paperId);
      onPaperUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run reference check');
    } finally {
      setLoadingReferenceCheck(false);
    }
  };

  const handleNewRound = async () => {
    setLoadingNewRound(true);
    setError(null);
    try {
      const updated = await startNewRound(paperId);
      onPaperUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start new round');
    } finally {
      setLoadingNewRound(false);
    }
  };

  const handleSetPaperDeadline = async () => {
    if (!paperDeadlineInput) return;
    setLoading(true);
    setError(null);
    try {
      const created = await createCalendarEvent({
        title: `Deadline: ${paperTitle}`,
        date: paperDeadlineInput,
        type: 'paper_deadline',
        paper_id: paperId,
        color: '#ef4444',
      });
      // Update local input so the UI reflects saved deadline immediately
      if (created && created.date) setPaperDeadlineInput(created.date);
      const updated = await getPaper(paperId);
      onPaperUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set paper deadline');
    } finally {
      setLoading(false);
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

  return (
    <div className="flex flex-col gap-5">
      <span className="text-xs font-semibold uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent-foreground dark:to-accent px-3 py-1 rounded-full w-fit border border-primary/20 bg-primary/5">
        Host View
      </span>

      <div className="flex items-center gap-2">
        <span className={`text-xs font-bold px-3 py-1 rounded-full ${STATUS_COLORS[status] ?? 'bg-neutral-100 text-neutral-700'}`}>
          {STATUS_LABELS[status] ?? status}
        </span>
        <span className="text-xs font-semibold px-2 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
          Round {round}
        </span>
      </div>

      {!isTerminal && (
        <div className="flex items-center gap-1">
          {STAGES.map((s, i) => (
            <div key={s} className="flex items-center gap-1 flex-1">
              <div
                className={`h-1.5 flex-1 rounded-full transition-all ${
                  i < stageIdx
                    ? 'bg-primary'
                    : i === stageIdx
                    ? 'bg-primary/60'
                    : 'bg-border'
                }`}
              />
              {i === stageIdx && (
                <span className="text-[9px] font-semibold text-primary whitespace-nowrap hidden sm:block">
                  {STATUS_LABELS[s]}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      <Divider />

      <a
        href={overleafUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 bg-gradient-to-r from-primary to-accent-foreground dark:to-accent hover:opacity-90 text-white text-xs font-medium px-4 py-2.5 rounded-xl transition-all duration-200 shadow-sm hover:shadow-md"
      >
        <ExternalLink size={13} />
        Open in Overleaf
      </a>

      {error && <p className="text-xs text-red-500 dark:text-red-400">{error}</p>}

      {status === 'reviewer_assignment' && (
        <div className="flex flex-col gap-4">
          {!deadlineDate && (
            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-5 flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="text-amber-600 dark:text-amber-400 mt-0.5" size={18} />
                <div className="flex-1">
                  <h4 className="text-sm font-bold text-amber-800 dark:text-amber-200">Paper Deadline Required</h4>
                  <p className="text-xs text-amber-700/80 dark:text-amber-300/80 mt-1 leading-relaxed">
                    You must set the overall paper submission deadline before assigning reviewers or setting invite response deadlines.
                  </p>
                </div>
              </div>
              
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-amber-800 dark:text-amber-200 uppercase tracking-tighter">
                  New Paper Deadline
                </label>
                <div className="flex gap-2">
                  <input
                    type="date" lang="en-US"
                    min={todayLocalStr}
                    value={paperDeadlineInput}
                    onChange={(e) => setPaperDeadlineInput(e.target.value)}
                    className="flex-1 bg-white dark:bg-neutral-800 border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-amber-500 outline-none transition"
                  />
                  <button
                    onClick={handleSetPaperDeadline}
                    disabled={!paperDeadlineInput || loading}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition shadow-sm disabled:opacity-50"
                  >
                    Set Deadline
                  </button>
                </div>
              </div>
            </div>
          )}

          {deadlineDate && (
            <>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <Clock size={11} /> Response Deadline <span className="text-muted-foreground font-normal">(shared for all reviewers)</span>
                </label>
                <div className="flex gap-2">
                  <input
                    ref={responseDeadlineRef}
                    type="date" lang="en-US"
                    min={todayLocalStr}
                    max={deadlineDate}
                    value={responseDeadline}
                    onChange={e => setResponseDeadlineState(e.target.value)}
                    className="flex-1 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-600 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                  />
                  <button
                    onClick={handleSaveResponseDeadline}
                    disabled={!responseDeadline || loading}
                    className="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold rounded-xl transition disabled:opacity-40"
                  >
                    Save
                  </button>
                </div>
                {responseDeadline && (
                  <p className="text-[10px] text-violet-600 dark:text-violet-400">
                    Reviewers must respond by {responseDeadline}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border bg-muted/30">
                <Users size={13} className="text-primary flex-shrink-0" />
                <span className="text-xs font-semibold">
                  {acceptedReviewers.length} accepted, {pendingInvitationReviewers.length} pending invitation
                </span>
              </div>

              <button
                onClick={() => setShowAssign(v => !v)}
                disabled={loading}
                className="flex items-center justify-center gap-2 border border-border bg-card hover:bg-muted/60 text-foreground text-xs font-medium px-4 py-2.5 rounded-xl transition disabled:opacity-50"
              >
                <UserPlus size={13} /> Assign Reviewer
              </button>

              {showAssign && (
                <div className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-2xl p-3.5 flex flex-col gap-2.5">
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
                            !authors.includes(m.name)
                          )
                          .map(m => (
                            <div
                              key={m.user_id}
                              className="px-3 py-2.5 flex flex-col gap-0.5 hover:bg-primary/10 cursor-pointer transition-colors"
                              onClick={() => { setNewReviewer(m.name); setShowReviewerSuggestions(false); deadlineInputRef.current?.focus(); }}
                            >
                              <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">{m.name}</span>
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400">{m.email}</span>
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
                      disabled={loading || !newDeadline}
                      className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition disabled:opacity-50"
                    >
                      {loading ? 'Assigning...' : 'Assign'}
                    </button>
                    <button
                      onClick={() => { setShowAssign(false); setError(null); }}
                      className="px-3 py-1.5 rounded-lg bg-neutral-200 dark:bg-neutral-700 text-xs transition hover:bg-neutral-300"
                    >
                      <X size={12} />
                    </button>
                  </div>
                </div>
              )}

              {flash && (
                <div className="flex items-center gap-2 text-green-600 dark:text-green-400 text-xs">
                  <CheckCircle size={13} /> Reviewer assigned
                </div>
              )}

              {acceptedPendingApproval.length > 0 && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20">
                    <AlertCircle size={13} className="text-amber-600 dark:text-amber-400" />
                    <span className="text-xs font-semibold text-amber-800 dark:text-amber-200">
                      Host approval needed for accepted reviewers
                    </span>
                  </div>
                  {acceptedPendingApproval.map((req) => (
                    <div key={`approve-${req.reviewer_info.id}`} className="flex items-center justify-between gap-2 bg-amber-50/60 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                          {req.reviewer_info.avatar}
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-medium text-foreground">{req.reviewer_info.name}</span>
                          <span className="text-[10px] text-amber-700 dark:text-amber-400">Accepted — needs approval</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleResolveRequest(req.reviewer_info.id, true)}
                          disabled={loading}
                          className="text-[10px] font-semibold text-white bg-amber-600 hover:bg-amber-700 px-2.5 py-1 rounded-lg transition disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleResolveRequest(req.reviewer_info.id, false)}
                          disabled={loading}
                          className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/40 hover:bg-amber-200 dark:hover:bg-amber-900/60 px-2.5 py-1 rounded-lg transition disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {acceptedReviewers.length > 0 && (
                <button
                  onClick={() => handleAdvanceStage('venue_decision')}
                  disabled={loadingStage || !canProceedToVenue || pendingRequests.length > 0}
                  className="flex items-center justify-center gap-2 bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loadingStage ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                  All Responded → Proceed to Venue Decision
                </button>
              )}
            </>
          )}
        </div>
      )}

      {status === 'venue_decision' && (
        <div className="flex flex-col gap-3">
          <div className="p-3 rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-900/20">
            <p className="text-xs font-semibold text-violet-800 dark:text-violet-200 mb-1">Select venue for submission</p>
            <p className="text-[10px] text-violet-700 dark:text-violet-400">A paper can only be submitted to one venue at a time.{round > 1 && ' You can change the venue for this new round.'}</p>
          </div>
          <VenueSelector
            paperId={paperId}
            selectedVenueId={venueId}
            labId={labId}
            onVenueSelected={(updated) => {
              setVenueId(updated.venue_id ?? null);
              onPaperUpdated?.(updated);
            }}
          />
          <button
            onClick={() => handleAdvanceStage('in_review')}
            disabled={loadingStage || !venueId}
            className="flex items-center justify-center gap-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition disabled:opacity-50"
          >
            {loadingStage ? <Loader2 size={13} className="animate-spin" /> : <ChevronRight size={13} />}
            Confirm & Start Review
          </button>
        </div>
      )}

      {status === 'in_review' && (
        <div className="flex flex-col gap-3">
          <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20">
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Review in progress</p>
            <p className="text-[10px] text-amber-700 dark:text-amber-400 mt-0.5">
              Paper advances to Review Done automatically when all four checks are complete.
            </p>
          </div>

          {/* Checklist items */}
          <div className="flex flex-col gap-2">
            {/* Reviewer reviews */}
            <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-border bg-card">
              <div className={`w-4 h-4 rounded-full flex-shrink-0 flex items-center justify-center ${reviewDoneChecklist?.reviewer_review_done ? 'bg-green-500' : 'bg-neutral-200 dark:bg-neutral-700'}`}>
                {reviewDoneChecklist?.reviewer_review_done
                  ? <CheckCircle size={10} className="text-white" />
                  : <Clock size={9} className="text-neutral-400 dark:text-neutral-500" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-foreground">Reviewer Reviews</p>
                <p className="text-[10px] text-muted-foreground">
                  {reviewers.filter(r => r.review_complete).length}/{reviewers.length} reviewers completed
                </p>
              </div>
            </div>

            {/* AI Review */}
            <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-border bg-card">
              <div className={`w-4 h-4 rounded-full flex-shrink-0 flex items-center justify-center ${reviewDoneChecklist?.ai_review_done ? 'bg-green-500' : 'bg-neutral-200 dark:bg-neutral-700'}`}>
                {reviewDoneChecklist?.ai_review_done
                  ? <CheckCircle size={10} className="text-white" />
                  : <Clock size={9} className="text-neutral-400 dark:text-neutral-500" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-foreground">AI Review</p>
                <p className="text-[10px] text-muted-foreground">{reviewDoneChecklist?.ai_review_done ? 'Completed' : 'Not started'}</p>
              </div>
              <button
                onClick={handleAiReview}
                disabled={loadingAiReview}
                className="flex items-center gap-1 px-2.5 py-1 bg-violet-600 hover:bg-violet-700 text-white text-[10px] font-semibold rounded-lg transition disabled:opacity-50 flex-shrink-0"
              >
                {loadingAiReview ? <Loader2 size={9} className="animate-spin" /> : <ChevronRight size={9} />}
                {reviewDoneChecklist?.ai_review_done ? 'Re-run' : 'Run'}
              </button>
            </div>

            {/* Format Check */}
            <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-border bg-card">
              <div className={`w-4 h-4 rounded-full flex-shrink-0 flex items-center justify-center ${reviewDoneChecklist?.format_check_done ? 'bg-green-500' : 'bg-neutral-200 dark:bg-neutral-700'}`}>
                {reviewDoneChecklist?.format_check_done
                  ? <CheckCircle size={10} className="text-white" />
                  : <Clock size={9} className="text-neutral-400 dark:text-neutral-500" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-foreground">Format Check</p>
                <p className="text-[10px] text-muted-foreground">{reviewDoneChecklist?.format_check_done ? 'Completed' : 'Not started'}</p>
              </div>
              {!reviewDoneChecklist?.format_check_done && (
                <button
                  onClick={handleFormatCheck}
                  disabled={loadingFormatCheck}
                  className="flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-semibold rounded-lg transition disabled:opacity-50 flex-shrink-0"
                >
                  {loadingFormatCheck ? <Loader2 size={9} className="animate-spin" /> : <ChevronRight size={9} />}
                  Run
                </button>
              )}
            </div>

            {/* Reference Check */}
            <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-border bg-card">
              <div className={`w-4 h-4 rounded-full flex-shrink-0 flex items-center justify-center ${reviewDoneChecklist?.reference_check_done ? 'bg-green-500' : 'bg-neutral-200 dark:bg-neutral-700'}`}>
                {reviewDoneChecklist?.reference_check_done
                  ? <CheckCircle size={10} className="text-white" />
                  : <Clock size={9} className="text-neutral-400 dark:text-neutral-500" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-foreground">Reference Check</p>
                <p className="text-[10px] text-muted-foreground">{reviewDoneChecklist?.reference_check_done ? 'Completed' : 'Not started'}</p>
              </div>
              {!reviewDoneChecklist?.reference_check_done && (
                <button
                  onClick={handleReferenceCheck}
                  disabled={loadingReferenceCheck}
                  className="flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-semibold rounded-lg transition disabled:opacity-50 flex-shrink-0"
                >
                  {loadingReferenceCheck ? <Loader2 size={9} className="animate-spin" /> : <ChevronRight size={9} />}
                  Run
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {status === 'accepted' && (
        <div className="p-4 rounded-xl border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 flex items-center gap-3">
          <Trophy size={20} className="text-green-600 dark:text-green-400 flex-shrink-0" />
          <div>
            <p className="text-xs font-bold text-green-800 dark:text-green-200">Paper Accepted!</p>
            <p className="text-[10px] text-green-700 dark:text-green-400">Congratulations — this paper has been accepted.</p>
          </div>
        </div>
      )}

      {(status === 'rejected' || status === 'change_required') && (
        <div className="flex flex-col gap-3">
          <div className={`p-3 rounded-xl border ${status === 'rejected' ? 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20' : 'border-orange-200 dark:border-orange-800 bg-orange-50 dark:bg-orange-900/20'}`}>
            <p className={`text-xs font-semibold ${status === 'rejected' ? 'text-red-800 dark:text-red-200' : 'text-orange-800 dark:text-orange-200'}`}>
              {status === 'rejected' ? 'Paper Rejected' : 'Changes Required'}
            </p>
            <p className={`text-[10px] mt-0.5 ${status === 'rejected' ? 'text-red-700 dark:text-red-400' : 'text-orange-700 dark:text-orange-400'}`}>
              Authors can revise the paper and start a new review round.
            </p>
          </div>
          <button
            onClick={handleNewRound}
            disabled={loadingNewRound}
            className="flex items-center justify-center gap-2 bg-primary hover:opacity-90 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition disabled:opacity-50"
          >
            {loadingNewRound ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
            Start Round {round + 1}
          </button>
        </div>
      )}

      <Divider />

      <div className="flex flex-col gap-2">
        <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">
          Reviewers — Round {round}
        </span>
        {approvedReviewers.length === 0 ? (
          <p className="text-xs text-neutral-400 dark:text-neutral-600 italic">None assigned yet</p>
        ) : (
          approvedReviewers.map(r => {
            const activeReq = requests?.find(
              req => req.reviewer_info.id === r.id && req.status === 'pending' && req.type !== 'assignment'
            );
            return (
              <div key={r.id} className="flex flex-col gap-1.5">
                <div
                  className="group flex items-center gap-2.5 bg-muted/30 border border-border rounded-xl px-3 py-2 hover:border-primary/40 hover:bg-muted/50 transition-colors cursor-pointer"
                  onClick={() => setSelectedReviewer(r)}
                >
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-accent-foreground dark:to-accent flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                    {r.avatar}
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-xs text-foreground font-medium block truncate">{r.name}</span>
                    <span className="text-[10px] text-muted-foreground">{r.email}</span>
                  </div>
                  <ChevronRight size={12} className="text-muted-foreground opacity-0 group-hover:opacity-100 flex-shrink-0" />
                  {!isTerminal && status !== 'in_review' && status !== 'review_done' && (
                    <button
                      onClick={e => { e.stopPropagation(); handleRemove(r); }}
                      disabled={loading}
                      className="text-muted-foreground hover:text-red-500 transition-colors p-0.5 rounded disabled:opacity-50"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
                {activeReq && (
                  <div className="flex flex-col gap-2 ml-4 p-3 bg-blue-50/50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800/40 rounded-xl">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                      Requests to {activeReq.type === 'decline' ? 'Decline' : 'Reschedule'}
                    </span>
                    <p className="text-xs text-foreground bg-white dark:bg-black/20 p-2 rounded-lg border border-border/50 whitespace-pre-wrap">
                      {activeReq.reason}
                    </p>
                    <div className="flex gap-2">
                      <button onClick={() => handleResolveRequest(r.id, true)} disabled={loading} className="flex-1 text-[10px] font-semibold text-white bg-blue-600 hover:bg-blue-700 py-1.5 rounded-lg transition disabled:opacity-50">Accept</button>
                      <button onClick={() => handleResolveRequest(r.id, false)} disabled={loading} className="flex-1 text-[10px] font-semibold text-neutral-600 dark:text-neutral-300 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 py-1.5 rounded-lg transition disabled:opacity-50">Reject</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {pendingInvitationReviewers.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">
            Pending Invitations
          </span>
          {pendingInvitationReviewers.map((r) => (
            <div key={`pending-${r.id}`} className="flex items-center gap-2.5 bg-cyan-50/60 dark:bg-cyan-900/20 border border-cyan-200 dark:border-cyan-800 rounded-xl px-3 py-2">
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-cyan-500 to-blue-500 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                {r.avatar}
              </div>
              <div className="flex-1 min-w-0">
                <span className="text-xs text-foreground font-medium block truncate">{r.name}</span>
                <span className="text-[10px] text-cyan-700 dark:text-cyan-400">Waiting for accept / decline</span>
              </div>
              {!isTerminal && status !== 'in_review' && status !== 'review_done' && (
                <button
                  onClick={() => handleRemove(r)}
                  disabled={loading}
                  className="text-muted-foreground hover:text-red-500 transition-colors p-0.5 rounded disabled:opacity-50"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Past round reviewers */}
      {pastRoundReviewers.length > 0 && (
        <>
          <Divider />
          <div className="flex flex-col gap-2">
            <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Past Round Reviewers</span>
            {pastRoundReviewers.map(pr => (
              <div key={pr.round} className="flex flex-col gap-1">
                <span className="text-[10px] font-semibold text-muted-foreground">Round {pr.round}</span>
                <div className="flex flex-wrap gap-1.5">
                  {pr.reviewers.map(r => (
                    <div key={r.id} className="flex items-center gap-1.5 bg-muted/40 border border-border rounded-lg px-2 py-1">
                      <div className="w-5 h-5 rounded-full bg-muted flex items-center justify-center text-[9px] font-bold text-muted-foreground">{r.avatar}</div>
                      <span className="text-[10px] text-muted-foreground">{r.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <ReviewerProfilePanel reviewer={selectedReviewer} onClose={() => setSelectedReviewer(null)} />
    </div>
  );
}
