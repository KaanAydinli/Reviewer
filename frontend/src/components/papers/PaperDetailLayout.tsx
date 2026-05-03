'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, AlertTriangle, Bell, ChevronDown, ExternalLink, FileText, Send, Trash2, UserPlus } from 'lucide-react';
import { addAuthors, archivePaper, deletePaper, getPaper, listAuthorCandidates, notifyReviewers, retryAiReview, type Paper, type UserBrief, REVIEWER_STATUS_LABEL } from '@/lib/papers';
import { StatusProgressBar } from './StatusProgressBar';
import { Avatar, ReviewerStatusList } from './ReviewerStatusList';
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
  const paperRef = useRef(paper);
  const role = deriveRole(paper, currentUserId, isHost);
  const myReviewer = paper.reviewers.find((r) => r.user.id === currentUserId);
  const [retrying, setRetrying] = useState(false);
  const [confirmMode, setConfirmMode] = useState<null | 'archive' | 'delete'>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    paperRef.current = paper;
  }, [paper]);

  // Forward updates to parent
  useEffect(() => {
    onPaperChange(paper);
  }, [paper, onPaperChange]);

  // Keep the open paper view fresh independently of the lab-wide list poll.
  useEffect(() => {
    let cancelled = false;
    let busy = false;

    const tick = async () => {
      if (busy) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      busy = true;
      try {
        const fresh = await getPaper(paper.id);
        if (cancelled) return;

        const current = paperRef.current;
        const changed =
          current.updated_at !== fresh.updated_at ||
          current.status !== fresh.status ||
          current.round !== fresh.round ||
          current.pending_request_count !== fresh.pending_request_count ||
          current.authors.length !== fresh.authors.length ||
          current.reviewers.length !== fresh.reviewers.length ||
          current.meta.global_deadline !== fresh.meta.global_deadline ||
          current.reviewers.some((reviewer, index) => {
            const nextReviewer = fresh.reviewers[index];
            return (
              !nextReviewer ||
              reviewer.id !== nextReviewer.id ||
              reviewer.status !== nextReviewer.status ||
              reviewer.deadline !== nextReviewer.deadline
            );
          }) ||
          current.authors.some((author, index) => author.id !== fresh.authors[index]?.id);

        if (!changed) return;

        setPaper(fresh);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('papers:changed', {
              detail: { paperId: fresh.id, reason: 'updated' },
            }),
          );
        }
      } catch {
        /* ignore polling errors */
      } finally {
        busy = false;
      }
    };

    void tick();
    const interval = setInterval(tick, 6000);
    const onFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void tick();
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [paper.id]);

  const update = (next: Paper) => setPaper(next);

  return (
    <div className="space-y-6">
      {/* Header: identity + primary Overleaf CTA + secondary actions */}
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
            confirmMode ? (
              <div
                className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${
                  confirmMode === 'delete'
                    ? 'border-rose-500/40 bg-rose-500/10'
                    : 'border-amber-500/40 bg-amber-500/10'
                }`}
              >
                <span
                  className={`font-medium ${
                    confirmMode === 'delete'
                      ? 'text-rose-700 dark:text-rose-300'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {confirmMode === 'delete' ? 'Delete permanently?' : 'Archive this paper?'}
                </span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleteError(null);
                    setDeleting(true);
                    try {
                      if (confirmMode === 'delete') {
                        await deletePaper(paper.id);
                      } else {
                        await archivePaper(paper.id);
                      }
                      if (typeof window !== 'undefined') {
                        window.dispatchEvent(
                          new CustomEvent('papers:changed', {
                            detail: { paperId: paper.id, reason: 'deleted' },
                          }),
                        );
                      }
                      router.back();
                      router.refresh();
                    } catch (e) {
                      setDeleteError(
                        e instanceof Error
                          ? e.message
                          : confirmMode === 'delete'
                            ? 'Delete failed'
                            : 'Archive failed',
                      );
                      setDeleting(false);
                    }
                  }}
                  className={`rounded-md px-2 py-1 font-semibold text-white disabled:opacity-50 ${
                    confirmMode === 'delete'
                      ? 'bg-rose-600 hover:bg-rose-500'
                      : 'bg-amber-600 hover:bg-amber-500'
                  }`}
                >
                  {deleting
                    ? confirmMode === 'delete'
                      ? 'Deleting…'
                      : 'Archiving…'
                    : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmMode(null);
                    setDeleteError(null);
                  }}
                  className="rounded-md border border-neutral-300 dark:border-neutral-700 px-2 py-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmMode('archive')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 px-2.5 py-2 text-xs text-neutral-500 hover:border-amber-500/40 hover:bg-amber-500/5 hover:text-amber-600 dark:hover:text-amber-300"
                  aria-label="Archive paper"
                  title="Archive (hides from the list, keeps history)"
                >
                  <Archive size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmMode('delete')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 px-2.5 py-2 text-xs text-neutral-500 hover:border-rose-500/40 hover:bg-rose-500/5 hover:text-rose-600 dark:hover:text-rose-300"
                  aria-label="Delete paper permanently"
                  title="Delete permanently (removes the paper and its history)"
                >
                  <Trash2 size={13} />
                </button>
              </>
            )
          )}
        </div>
      </header>

      {deleteError && (
        <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
          {deleteError}
        </p>
      )}

      {/* Slim status stepper */}
      <StatusProgressBar status={paper.status} />

      {/* Two-column body — preview narrow, actions wide */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <PaperPreview paper={paper} />

        <div className="space-y-5">
          {(paper.status === 'WAITING_FOR_REVIEW' || paper.status === 'REVIEW_IN_PROGRESS') && role === 'host' && (
            <PrimarySection
              title="Assign reviewers"
              subtitle={
                paper.status === 'WAITING_FOR_REVIEW'
                  ? 'Pick reviewers for this round and set the deadline.'
                  : 'Review has started. You can keep adding reviewers to this round.'
              }
            >
              <ReviewerAssignPanel paper={paper} onAssigned={update} />
            </PrimarySection>
          )}

          {paper.status === 'WAITING_FOR_REVIEW' && role !== 'host' && (
            <Idle text="Waiting for the host to assign reviewers." />
          )}

          {paper.status === 'REVIEW_IN_PROGRESS' && (
            <>
              {myReviewer && role === 'reviewer' && (
                <PrimarySection title="Your review" subtitle="Open Overleaf, leave comments, then finish your review.">
                  <ReviewPanel paper={paper} reviewer={myReviewer} onUpdated={update} />
                </PrimarySection>
              )}
              <PrimarySection title="Reviewers" subtitle={`${paper.reviewers.length} assigned · ${paper.reviewers.filter((r) => r.status === 'COMPLETED').length} done`}>
                <ReviewerStatusList paper={paper} isHost={isHost} onChange={update} />
              </PrimarySection>
            </>
          )}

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
            <PrimarySection title={paper.meta.ai_review_error ? 'AI review failed' : 'AI review running'}>
              {paper.meta.ai_review_error ? (
                <div className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
                  <p>{paper.meta.ai_review_error}</p>
                  {role === 'host' && (
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={async () => {
                        setRetrying(true);
                        try {
                          const fresh = await retryAiReview(paper.id);
                          update(fresh);
                        } finally {
                          setRetrying(false);
                        }
                      }}
                      className="mt-2 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-white disabled:opacity-50"
                    >
                      {retrying ? 'Retrying…' : 'Retry AI review'}
                    </button>
                  )}
                </div>
              ) : (
                <Spinner label="The AI reviewer is leaving comments on your Overleaf project." />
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

          {role === 'author' && <NotifyReviewersPanel paper={paper} />}

          {isHost && (
            <AddAuthorsPanel
              key={[
                paper.id,
                paper.status,
                paper.round,
                paper.authors.map((author) => author.id).sort().join(','),
                paper.reviewers
                  .map((reviewer) => `${reviewer.user.id}:${reviewer.status}`)
                  .sort()
                  .join(','),
              ].join('|')}
              paper={paper}
              onUpdated={update}
            />
          )}

          <PreviousReviewersPanel paper={paper} />

          <CollapsibleActivity paperId={paper.id} />
        </div>
      </div>
    </div>
  );
}

function PaperPreview({ paper }: { paper: Paper }) {
  const sections = [
    'Abstract',
    '1. Introduction',
    '2. Related Work',
    '3. Methodology',
    '4. Experiments',
    '5. Results & Discussion',
    '6. Conclusion',
    '7. References',
  ];

  return (
    <aside className="lg:sticky lg:top-2 lg:self-start">
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 p-3">
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-5 py-6 shadow-sm">
          {/* Title + authors — extracted, "real paper" feel */}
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
          </div>

          {/* Redacted body */}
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
          <div
            key={i}
            className={`h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800 ${w}`}
          />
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
  const eligibleReviewers = paper.reviewers.filter((reviewer) => reviewer.status !== 'DECLINED');

  const toggleId = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleSend = async () => {
    if (eligibleReviewers.length === 0) {
      setError('There are no reviewers available to notify right now.');
      return;
    }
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

  const targetCount = selectedIds.size > 0 ? selectedIds.size : eligibleReviewers.length;
  const hasEligibleReviewers = eligibleReviewers.length > 0;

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
              Use this when you replied in Overleaf and want reviewers to come back and check the discussion.
            </p>
            {hasEligibleReviewers ? (
              <>
                <p className="mb-3 text-[11px] text-neutral-400">
                  Select specific reviewers, or leave all unchecked to notify everyone still relevant to this round.
                </p>
                <div className="space-y-2">
                  {eligibleReviewers.map((r) => (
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
                        r.status === 'COMPLETED'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-neutral-400'
                      }`}>
                        {REVIEWER_STATUS_LABEL[r.status]}
                      </span>
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <p className="rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-4 text-sm text-neutral-500 dark:text-neutral-400">
                No reviewers are currently available to notify.
              </p>
            )}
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
              placeholder="I replied under your Overleaf comment. Could you take another look?"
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
              {!hasEligibleReviewers
                ? 'No active notification targets'
                : targetCount === eligibleReviewers.length
                ? `All ${eligibleReviewers.length} reviewer${eligibleReviewers.length !== 1 ? 's' : ''} will be notified`
                : `${targetCount} reviewer${targetCount !== 1 ? 's' : ''} selected`}
            </p>
            <button
              type="button"
              disabled={sending || !hasEligibleReviewers}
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

function AddAuthorsPanel({ paper, onUpdated }: { paper: Paper; onUpdated: (p: Paper) => void }) {
  const [open, setOpen] = useState(false);
  const [candidates, setCandidates] = useState<UserBrief[] | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const loading = open && candidates === null && error === null;

  useEffect(() => {
    if (!open || candidates !== null) return;
    let cancelled = false;
    listAuthorCandidates(paper.id)
      .then((data) => {
        if (!cancelled) setCandidates(data);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load candidates');
      });
    return () => {
      cancelled = true;
    };
  }, [open, candidates, paper.id]);

  const toggleId = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleConfirm = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const updated = await addAuthors(paper.id, [...selectedIds]);
      onUpdated(updated);
      setSelectedIds(new Set());
      setCandidates(null); // force refresh next open
      setConfirming(false);
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add authors');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedNames = candidates
    ? candidates.filter((c) => selectedIds.has(c.id)).map((c) => c.display_name)
    : [];

  return (
    <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-neutral-900/40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-3 text-left text-neutral-500 transition hover:text-neutral-800 dark:hover:text-neutral-200"
      >
        <div className="flex items-center gap-2">
          <UserPlus size={13} />
          <span className="text-xs font-semibold uppercase tracking-wide">Add authors</span>
        </div>
        <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="border-t border-neutral-200 dark:border-neutral-800 px-5 py-4 space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <p>
              Use sparingly. Adding an author after the paper exists grants them
              author-level access regardless of the current review stage. Anyone
              actively reviewing this paper (pending or rescheduled) is hidden
              and cannot be added — to prevent reviewer/author conflicts.
            </p>
          </div>

          {loading && (
            <p className="text-xs text-neutral-500">Loading candidates…</p>
          )}

          {!loading && candidates && candidates.length === 0 && (
            <p className="rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-6 text-center text-sm text-neutral-500">
              No eligible lab members to add.
            </p>
          )}

          {!loading && candidates && candidates.length > 0 && (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {candidates.map((u) => (
                <label key={u.id} className="flex items-center gap-2.5 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(u.id)}
                    onChange={() => toggleId(u.id)}
                    className="h-3.5 w-3.5 rounded border-neutral-300 dark:border-neutral-600 accent-primary"
                  />
                  <span className="text-sm text-neutral-800 dark:text-neutral-200 group-hover:text-neutral-900 dark:group-hover:text-neutral-100">
                    {u.display_name}
                  </span>
                  {u.email && (
                    <span className="text-[11px] text-neutral-400 truncate">{u.email}</span>
                  )}
                </label>
              ))}
            </div>
          )}

          {error && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
              {error}
            </p>
          )}

          {confirming ? (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-3 text-xs space-y-2">
              <p className="font-medium text-amber-800 dark:text-amber-200">
                Add {selectedIds.size} author{selectedIds.size !== 1 ? 's' : ''}
                {selectedNames.length > 0 && ` — ${selectedNames.join(', ')}`}?
              </p>
              <p className="text-amber-800/80 dark:text-amber-200/80">
                They will be notified by email and gain full author access.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirm}
                  className="rounded-md bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                >
                  {submitting ? 'Adding…' : 'Confirm add'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirming(false)}
                  className="rounded-md border border-neutral-300 dark:border-neutral-700 px-2.5 py-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-neutral-400">
                {selectedIds.size > 0
                  ? `${selectedIds.size} selected`
                  : 'Select one or more lab members'}
              </p>
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={() => setConfirming(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
              >
                <UserPlus size={13} />
                Review &amp; add
              </button>
            </div>
          )}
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
        <span className="text-xs font-semibold uppercase tracking-wide">
          Activity log
        </span>
        <ChevronDown
          size={14}
          className={`transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="border-t border-neutral-200 dark:border-neutral-800 px-5 py-4">
          <ActivityFeed scope={{ paperId }} />
        </div>
      )}
    </section>
  );
}

function PreviousReviewersPanel({ paper }: { paper: Paper }) {
  const [open, setOpen] = useState(false);
  const previousRounds = paper.previous_reviewers ?? [];
  const reviewerCount = previousRounds.reduce((sum, round) => sum + round.reviewers.length, 0);
  const previousRoundCount = Math.max(paper.round - 1, 0);
  const reviewersByRound = new Map(previousRounds.map((round) => [round.round, round.reviewers]));
  const roundNumbers = Array.from({ length: previousRoundCount }, (_, index) => index + 1);

  if (paper.round <= 1) return null;

  return (
    <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-neutral-900/40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-3 text-left text-neutral-500 transition hover:text-neutral-800 dark:hover:text-neutral-200"
      >
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide">
            Previous reviewers
          </span>
          <p className="mt-0.5 text-[11px] text-neutral-400">
            {reviewerCount} reviewer assignment{reviewerCount !== 1 ? 's' : ''} across{' '}
            {previousRoundCount} previous round{previousRoundCount !== 1 ? 's' : ''}
          </p>
        </div>
        <ChevronDown
          size={14}
          className={`transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="space-y-4 border-t border-neutral-200 dark:border-neutral-800 px-5 py-4">
          {roundNumbers.map((roundNumber) => {
            const reviewers = reviewersByRound.get(roundNumber) ?? [];

            return (
              <div key={roundNumber} className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                  Round {roundNumber}
                </p>
                <span className="text-[11px] text-neutral-400">
                  {reviewers.length} reviewer{reviewers.length !== 1 ? 's' : ''}
                </span>
              </div>
              {reviewers.length === 0 ? (
                <p className="rounded-lg border border-dashed border-neutral-300 px-4 py-4 text-sm text-neutral-500 dark:border-neutral-700 dark:text-neutral-400">
                  No reviewers assigned in this round.
                </p>
              ) : (
                <div className="space-y-2">
                  {reviewers.map((reviewer) => (
                    <div
                      key={reviewer.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200/80 bg-white/50 px-3 py-2 text-sm dark:border-neutral-800 dark:bg-neutral-950/30"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar
                          name={reviewer.user.display_name}
                          photo={reviewer.user.photo_url ?? undefined}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-neutral-900 dark:text-neutral-100">
                            {reviewer.user.display_name}
                          </p>
                          <p className="truncate text-xs text-neutral-500">
                            {reviewer.user.email ?? 'No email'}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-shrink-0 flex-col items-end gap-1 text-right">
                        {reviewer.deadline && (
                          <span className="text-[11px] text-neutral-400">
                            Due {reviewer.deadline}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function PrimarySection({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 p-6 shadow-sm">
      <div className="mb-4">
        <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {subtitle}
          </p>
        )}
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
