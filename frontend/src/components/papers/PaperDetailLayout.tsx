'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCircle, ChevronDown, ChevronRight, ExternalLink, FileText, Loader2, Send, Trash2, UserPlus } from 'lucide-react';
import { deletePaper, getPaper, notifyReviewers, retryAiReview, runAiReview, runCitationCheck, runFormatCheck, startReview, type Paper, REVIEWER_STATUS_LABEL } from '@/lib/papers';
import { StatusProgressBar } from './StatusProgressBar';
import { ReviewerStatusList } from './ReviewerStatusList';
import { ReviewerAssignPanel } from './ReviewerAssignPanel';
import { ReviewPanel } from './ReviewPanel';
import { RatingPanel } from './RatingPanel';
import { ChecklistPanel } from './ChecklistPanel';
import { ActivityFeed } from './ActivityFeed';
import { RestartRoundButton } from './RestartRoundButton';

type Role = 'host' | 'author' | 'reviewer' | 'member';

type Props = {
  paper: Paper;
  currentUserId: string;
  isHost: boolean;
  onPaperChange: (paper: Paper) => void;
};

function deriveRole(paper: Paper, currentUserId: string, isHost: boolean): Role {
  if (isHost) return 'host';
  if (paper.authors.some((a) => a.id === currentUserId)) return 'author';
  if (paper.reviewers.some((r) => r.user.id === currentUserId)) return 'reviewer';
  return 'member';
}

export function PaperDetailLayout({ paper: initial, currentUserId, isHost, onPaperChange }: Props) {
  const router = useRouter();
  const [paper, setPaper] = useState(initial);
  const role = deriveRole(paper, currentUserId, isHost);
  const myReviewer = paper.reviewers.find((r) => r.user.id === currentUserId);
  const [retrying, setRetrying] = useState(false);
  const [runningCitation, setRunningCitation] = useState(false);
  const [runningFormat, setRunningFormat] = useState(false);
  const [runningAi, setRunningAi] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [startingReview, setStartingReview] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [showAddReviewer, setShowAddReviewer] = useState(false);

  useEffect(() => { onPaperChange(paper); }, [paper, onPaperChange]);

  // Reset add-reviewer panel when paper changes status
  useEffect(() => { setShowAddReviewer(false); }, [paper.status]);

  // Poll while AI is running in the parallel review phase.
  useEffect(() => {
    if (
      paper.status !== 'CITATION_CHECK' &&
      paper.status !== 'AI_REVIEW' &&
      !(paper.status === 'REVIEW_IN_PROGRESS' && paper.meta.ai_review_started_at && !paper.meta.ai_review_done_at && !paper.meta.ai_review_error)
    ) return;
    let cancelled = false;
    const tick = async () => {
      try {
        const fresh = await getPaper(paper.id);
        if (!cancelled) setPaper(fresh);
      } catch { /* ignore */ }
    };
    const interval = setInterval(tick, 6000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [paper.id, paper.status]);

  const update = (next: Paper) => setPaper(next);

  const activeReviewers = paper.reviewers.filter(
    (r) => r.status === 'PENDING' || r.status === 'RESCHEDULED',
  );
  const canStartReview =
    paper.status === 'WAITING_FOR_REVIEW' &&
    (role === 'host' || role === 'author') &&
    activeReviewers.length > 0;

  const handleStartReview = async () => {
    setStartError(null);
    setStartingReview(true);
    try {
      const updated = await startReview(paper.id);
      update(updated);
    } catch (e) {
      setStartError(e instanceof Error ? e.message : 'Failed to start review');
    } finally {
      setStartingReview(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pr-10">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-violet-500 text-white shadow-sm">
            <FileText size={14} />
          </span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-neutral-400">
              Paper · Round {paper.round}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              {role === 'host' ? 'Host view' : role === 'author' ? 'Author view' : role === 'reviewer' ? 'Reviewer view' : 'Lab view'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={paper.overleaf_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
          >
            <ExternalLink size={14} />
            Open in Overleaf
          </a>
          {(role === 'host' || role === 'author') && paper.status === 'READY_TO_SUBMIT' && (
            <RestartRoundButton paper={paper} onRestarted={update} />
          )}
          {isHost && (
            confirmDelete ? (
              <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs">
                <span className="font-medium text-rose-700 dark:text-rose-300">Delete permanently?</span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleteError(null);
                    setDeleting(true);
                    try {
                      await deletePaper(paper.id);
                      router.push('/dashboard');
                    } catch (e) {
                      setDeleteError(e instanceof Error ? e.message : 'Delete failed');
                      setDeleting(false);
                    }
                  }}
                  className="rounded-md bg-rose-600 px-2 py-1 font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                >
                  {deleting ? 'Deleting…' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => { setConfirmDelete(false); setDeleteError(null); }}
                  className="rounded-md border border-neutral-300 dark:border-neutral-700 px-2 py-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 px-2.5 py-2 text-xs text-neutral-500 hover:border-rose-500/40 hover:bg-rose-500/5 hover:text-rose-600 dark:hover:text-rose-300"
                aria-label="Delete paper"
              >
                <Trash2 size={13} />
              </button>
            )
          )}
        </div>
      </header>

      {deleteError && (
        <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
          {deleteError}
        </p>
      )}

      <StatusProgressBar status={paper.status} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <PaperPreview paper={paper} />

        <div className="space-y-5">

          {/* ── WAITING FOR REVIEW ── */}
          {paper.status === 'WAITING_FOR_REVIEW' && (
            <>
              {role === 'host' && (
                <PrimarySection
                  title="Assign reviewers"
                  subtitle="Pick reviewers and set deadlines. You can assign more later."
                >
                  <ReviewerAssignPanel paper={paper} onAssigned={update} />
                </PrimarySection>
              )}

              {paper.reviewers.length > 0 && (
                <PrimarySection
                  title="Reviewers"
                  subtitle={`${activeReviewers.length} pending · ${paper.reviewers.filter(r => r.status === 'COMPLETED').length} done`}
                >
                  <ReviewerStatusList paper={paper} isHost={isHost} onChange={update} />

                  {/* Deadline info */}
                  {paper.meta.response_deadline && (
                    <p className="mt-3 text-xs text-neutral-500">
                      Response deadline:{' '}
                      <span className="font-medium text-amber-600 dark:text-amber-400">
                        {paper.meta.response_deadline}
                      </span>
                      {' '}— reviewers who haven't replied by then will be auto-accepted.
                    </p>
                  )}

                  {/* Start Review button */}
                  {(role === 'host' || role === 'author') && (
                    <div className="mt-4 flex flex-col gap-2">
                      {startError && (
                        <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
                          {startError}
                        </p>
                      )}
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={!canStartReview || startingReview}
                          onClick={handleStartReview}
                          title={activeReviewers.length === 0 ? 'Assign at least one reviewer first' : undefined}
                          className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {startingReview ? 'Starting…' : 'Start Review →'}
                        </button>
                      </div>
                    </div>
                  )}
                </PrimarySection>
              )}

              {paper.reviewers.length === 0 && role !== 'host' && (
                <Idle text="Waiting for the host to assign reviewers." />
              )}

              {/* Reviewer self-service (decline/reschedule) at any status */}
              {myReviewer && role === 'reviewer' && (
                <PrimarySection title="Your assignment">
                  <ReviewPanel paper={paper} reviewer={myReviewer} onUpdated={update} />
                </PrimarySection>
              )}
            </>
          )}

          {/* ── REVIEW IN PROGRESS ── */}
          {paper.status === 'REVIEW_IN_PROGRESS' && (
            <>
              {myReviewer && role === 'reviewer' && (
                <PrimarySection title="Your review" subtitle="Open Overleaf, leave comments, then finish your review.">
                  <ReviewPanel paper={paper} reviewer={myReviewer} onUpdated={update} />
                </PrimarySection>
              )}

              {/* Parallel checks checklist */}
              {(role === 'host' || role === 'author') && (
                <PrimarySection title="Parallel checks" subtitle="Run these alongside the review — paper advances when all are done.">
                  <div className="flex flex-col gap-2">
                    {/* Reviewer reviews */}
                    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
                      <div className={`w-4 h-4 rounded-full flex-shrink-0 flex items-center justify-center ${activeReviewers.length === 0 && paper.reviewers.length > 0 ? 'bg-emerald-500' : 'bg-neutral-200 dark:bg-neutral-700'}`}>
                        {activeReviewers.length === 0 && paper.reviewers.length > 0
                          ? <CheckCircle size={10} className="text-white" />
                          : <Loader2 size={9} className="text-neutral-400 animate-spin" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-neutral-900 dark:text-neutral-100">Reviewer reviews</p>
                        <p className="text-[10px] text-neutral-500">
                          {paper.reviewers.filter(r => r.status === 'COMPLETED').length}/{paper.reviewers.length} completed
                        </p>
                      </div>
                    </div>

                    {/* Citation check */}
                    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
                      <div className={`w-4 h-4 rounded-full flex-shrink-0 flex items-center justify-center ${paper.meta.citation_checked ? 'bg-emerald-500' : 'bg-neutral-200 dark:bg-neutral-700'}`}>
                        {paper.meta.citation_checked
                          ? <CheckCircle size={10} className="text-white" />
                          : <span className="w-2 h-2 rounded-full bg-neutral-400" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-neutral-900 dark:text-neutral-100">Citation check</p>
                        <p className="text-[10px] text-neutral-500">{paper.meta.citation_checked ? 'Completed' : 'Not started'}</p>
                      </div>
                      <button
                        type="button"
                        disabled={runningCitation}
                        onClick={async () => {
                          setRunningCitation(true);
                          try { const fresh = await runCitationCheck(paper.id); update(fresh); }
                          finally { setRunningCitation(false); }
                        }}
                        className="flex items-center gap-1 px-2.5 py-1 bg-cyan-600 hover:bg-cyan-700 text-white text-[10px] font-semibold rounded-lg transition disabled:opacity-50 flex-shrink-0"
                      >
                        {runningCitation ? <Loader2 size={9} className="animate-spin" /> : <ChevronRight size={9} />}
                        {paper.meta.citation_checked ? 'Re-run' : 'Run'}
                      </button>
                    </div>

                    {/* Format check */}
                    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
                      <div className={`w-4 h-4 rounded-full flex-shrink-0 flex items-center justify-center ${paper.meta.format_checked ? 'bg-emerald-500' : 'bg-neutral-200 dark:bg-neutral-700'}`}>
                        {paper.meta.format_checked
                          ? <CheckCircle size={10} className="text-white" />
                          : <span className="w-2 h-2 rounded-full bg-neutral-400" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-neutral-900 dark:text-neutral-100">Format check</p>
                        <p className="text-[10px] text-neutral-500">{paper.meta.format_checked ? 'Completed' : 'Not started'}</p>
                      </div>
                      <button
                        type="button"
                        disabled={runningFormat}
                        onClick={async () => {
                          setRunningFormat(true);
                          try { const fresh = await runFormatCheck(paper.id); update(fresh); }
                          finally { setRunningFormat(false); }
                        }}
                        className="flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-semibold rounded-lg transition disabled:opacity-50 flex-shrink-0"
                      >
                        {runningFormat ? <Loader2 size={9} className="animate-spin" /> : <ChevronRight size={9} />}
                        {paper.meta.format_checked ? 'Re-run' : 'Run'}
                      </button>
                    </div>

                    {/* AI review */}
                    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
                      <div className={`w-4 h-4 rounded-full flex-shrink-0 flex items-center justify-center ${paper.meta.ai_review_done_at ? 'bg-emerald-500' : paper.meta.ai_review_error ? 'bg-red-500' : paper.meta.ai_review_started_at ? 'bg-amber-400' : 'bg-neutral-200 dark:bg-neutral-700'}`}>
                        {paper.meta.ai_review_done_at
                          ? <CheckCircle size={10} className="text-white" />
                          : paper.meta.ai_review_started_at
                            ? <Loader2 size={9} className="text-white animate-spin" />
                            : <span className="w-2 h-2 rounded-full bg-neutral-400" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-neutral-900 dark:text-neutral-100">AI review</p>
                        <p className="text-[10px] text-neutral-500">
                          {paper.meta.ai_review_error ? 'Failed' : paper.meta.ai_review_done_at ? 'Completed' : paper.meta.ai_review_started_at ? 'Running…' : 'Not started'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={runningAi || (!paper.meta.ai_review_done_at && !paper.meta.ai_review_error && !!paper.meta.ai_review_started_at)}
                        onClick={async () => {
                          setRunningAi(true);
                          try { const fresh = await runAiReview(paper.id); update(fresh); }
                          finally { setRunningAi(false); }
                        }}
                        className="flex items-center gap-1 px-2.5 py-1 bg-violet-600 hover:bg-violet-700 text-white text-[10px] font-semibold rounded-lg transition disabled:opacity-50 flex-shrink-0"
                      >
                        {runningAi ? <Loader2 size={9} className="animate-spin" /> : <ChevronRight size={9} />}
                        {paper.meta.ai_review_done_at ? 'Re-run' : paper.meta.ai_review_error ? 'Retry' : 'Run'}
                      </button>
                    </div>
                  </div>
                </PrimarySection>
              )}

              <PrimarySection
                title="Reviewers"
                subtitle={`${paper.reviewers.length} assigned · ${paper.reviewers.filter((r) => r.status === 'COMPLETED').length} done`}
              >
                <ReviewerStatusList paper={paper} isHost={isHost} onChange={update} />

                {/* Inline "Add reviewer" toggle — host only */}
                {isHost && (
                  <div className="mt-4">
                    {showAddReviewer ? (
                      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 mt-2">
                        <p className="text-xs font-semibold text-neutral-500 uppercase tracking-wide mb-3">
                          Add reviewer
                        </p>
                        <ReviewerAssignPanel
                          paper={paper}
                          onAssigned={update}
                          onClose={() => setShowAddReviewer(false)}
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowAddReviewer(true)}
                        className="flex items-center gap-1.5 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 px-3 py-1.5 text-xs text-neutral-500 hover:border-primary hover:text-primary transition"
                      >
                        <UserPlus size={12} />
                        Add reviewer
                      </button>
                    )}
                  </div>
                )}
              </PrimarySection>
              {role === 'author' && <NotifyReviewersPanel paper={paper} />}
            </>
          )}

          {/* ── REVIEW DONE ── */}
          {paper.status === 'REVIEW_DONE' && (
            <>
              {(role === 'author' || role === 'host') && (
                <PrimarySection title="Rate reviewers" subtitle="A 1–5 rating and a short reason are required for each reviewer.">
                  <RatingPanel paper={paper} onSubmitted={update} />
                </PrimarySection>
              )}
              <PrimarySection title="Reviewers">
                <ReviewerStatusList paper={paper} isHost={isHost} onChange={update} />
              </PrimarySection>
            </>
          )}

          {paper.status === 'CITATION_CHECK' && <Spinner label="Running citation check…" />}

          {paper.status === 'AI_REVIEW' && (
            <PrimarySection title="AI review running">
              <Spinner label="The AI reviewer is leaving comments on your Overleaf project." />
              {paper.meta.ai_review_error && (
                <div className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
                  <p className="font-medium">AI review failed</p>
                  <p>{paper.meta.ai_review_error}</p>
                  {role === 'host' && (
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={async () => {
                        setRetrying(true);
                        try { const fresh = await retryAiReview(paper.id); update(fresh); }
                        finally { setRetrying(false); }
                      }}
                      className="mt-2 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-white"
                    >
                      {retrying ? 'Retrying…' : 'Retry AI review'}
                    </button>
                  )}
                </div>
              )}
            </PrimarySection>
          )}

          {paper.status === 'AI_CHECKLIST' && (
            <PrimarySection title="Pre-submission checklist" subtitle="Confirm each item before marking the paper ready.">
              {role === 'author' || role === 'host' ? (
                <ChecklistPanel paper={paper} onUpdated={update} />
              ) : (
                <Idle text="Authors are completing the checklist." />
              )}
            </PrimarySection>
          )}

          {paper.status === 'READY_TO_SUBMIT' && (
            <PrimarySection title="Ready to submit">
              <p className="text-sm text-neutral-700 dark:text-neutral-200">
                All steps are complete. Submit the paper to your venue, or start
                a new round if revisions are needed.
              </p>
            </PrimarySection>
          )}

          {/* Reviewer self-service — visible at any stage after WAITING */}
          {myReviewer &&
            role === 'reviewer' &&
            paper.status !== 'WAITING_FOR_REVIEW' &&
            paper.status !== 'REVIEW_IN_PROGRESS' && (
            <PrimarySection title="Your assignment">
              <ReviewPanel paper={paper} reviewer={myReviewer} onUpdated={update} />
            </PrimarySection>
          )}

          <CollapsibleActivity paperId={paper.id} />
        </div>
      </div>
    </div>
  );
}

// ── Sub-components ──────────────────────────────────────────────────────────

function PaperPreview({ paper }: { paper: Paper }) {
  const sections = [
    'Abstract', '1. Introduction', '2. Related Work',
    '3. Methodology', '4. Experiments', '5. Results & Discussion',
    '6. Conclusion', '7. References',
  ];
  return (
    <aside className="lg:sticky lg:top-2 lg:self-start">
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 p-3">
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-5 py-6 shadow-sm">
          <div className="mb-5 text-center">
            <h1 className="font-serif text-[15px] font-semibold leading-snug text-neutral-900 dark:text-neutral-100">
              {paper.title || 'Untitled — pending scrape'}
            </h1>
            {paper.authors.length > 0 && (
              <p className="mt-2 text-[11px] text-neutral-600 dark:text-neutral-300">
                {paper.authors.map((a) => a.display_name).join(', ')}
              </p>
            )}
            <p className="mt-1.5 text-[9px] uppercase tracking-widest text-neutral-400">
              Academic Research Paper
            </p>
            {paper.meta.paper_deadline && (
              <p className="mt-2 inline-block rounded-md bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-400">
                Due {paper.meta.paper_deadline}
              </p>
            )}
          </div>
          <div className="space-y-3.5">
            {sections.map((section, idx) => (
              <RedactedSection key={section} title={section} variant={idx} />
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}

function RedactedSection({ title, variant }: { title: string; variant: number }) {
  const widths = [
    ['w-full', 'w-11/12', 'w-4/5'],
    ['w-full', 'w-10/12', 'w-9/12', 'w-7/12'],
    ['w-11/12', 'w-full', 'w-5/6'],
    ['w-full', 'w-11/12'],
  ][variant % 4];
  return (
    <div>
      <h2 className="mb-1.5 text-[9px] font-bold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
        {title}
      </h2>
      <div className="space-y-1">
        {widths.map((w, i) => (
          <div key={i} className={`h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800 ${w}`} />
        ))}
      </div>
    </div>
  );
}

function NotifyReviewersPanel({ paper }: { paper: Paper }) {
  const [open, setOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleId = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const handleSend = async () => {
    setSending(true);
    setError(null);
    setSent(false);
    try {
      await notifyReviewers(
        paper.id,
        selectedIds.size > 0 ? [...selectedIds] : [],
        message.trim() || undefined,
      );
      setSent(true);
      setMessage('');
      setSelectedIds(new Set());
      setTimeout(() => setSent(false), 4000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to send notification');
    } finally {
      setSending(false);
    }
  };

  const targetCount = selectedIds.size > 0 ? selectedIds.size : paper.reviewers.length;

  return (
    <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-neutral-900/40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-3 text-left text-neutral-500 transition hover:text-neutral-800 dark:hover:text-neutral-200"
      >
        <div className="flex items-center gap-2">
          <Bell size={13} />
          <span className="text-xs font-semibold uppercase tracking-wide">Notify reviewers</span>
        </div>
        <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="border-t border-neutral-200 dark:border-neutral-800 px-5 py-4 space-y-4">
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-3">
              Select reviewers to message — leave all unchecked to notify everyone.
            </p>
            <div className="space-y-2">
              {paper.reviewers.map((r) => (
                <label key={r.id} className="flex items-center gap-2.5 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(r.user.id)}
                    onChange={() => toggleId(r.user.id)}
                    className="h-3.5 w-3.5 rounded border-neutral-300 dark:border-neutral-600 accent-primary"
                  />
                  <span className="text-sm text-neutral-800 dark:text-neutral-200 group-hover:text-neutral-900 dark:group-hover:text-neutral-100">
                    {r.user.display_name}
                  </span>
                  <span className={`text-[11px] ${
                    r.status === 'COMPLETED' ? 'text-emerald-600 dark:text-emerald-400'
                    : r.status === 'DECLINED' ? 'text-rose-500 dark:text-rose-400'
                    : 'text-neutral-400'
                  }`}>
                    {REVIEWER_STATUS_LABEL[r.status]}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
              Message{' '}
              <span className="font-normal text-neutral-400">(optional — leave blank for a default message)</span>
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Please check your Overleaf comments and let us know if you have any questions."
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
              {error}
            </p>
          )}
          {sent && (
            <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              Notification sent successfully.
            </p>
          )}

          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-neutral-400">
              {targetCount === paper.reviewers.length
                ? `All ${paper.reviewers.length} reviewer${paper.reviewers.length !== 1 ? 's' : ''} will be notified`
                : `${targetCount} reviewer${targetCount !== 1 ? 's' : ''} selected`}
            </p>
            <button
              type="button"
              disabled={sending}
              onClick={handleSend}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
            >
              <Send size={13} />
              {sending ? 'Sending…' : 'Send notification'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function CollapsibleActivity({ paperId }: { paperId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-neutral-900/40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-3 text-left text-neutral-500 transition hover:text-neutral-800 dark:hover:text-neutral-200"
      >
        <span className="text-xs font-semibold uppercase tracking-wide">Activity log</span>
        <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="border-t border-neutral-200 dark:border-neutral-800 px-5 py-4">
          <ActivityFeed scope={{ paperId }} />
        </div>
      )}
    </section>
  );
}

function PrimarySection({ title, subtitle, children }: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 p-6 shadow-sm">
      <div className="mb-4">
        <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">{title}</h2>
        {subtitle && <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function Idle({ text }: { text: string }) {
  return (
    <p className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-8 text-center text-sm text-neutral-500">
      {text}
    </p>
  );
}

function Spinner({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-neutral-900/40 px-4 py-3 text-sm text-neutral-600 dark:text-neutral-300">
      <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      {label}
    </div>
  );
}
