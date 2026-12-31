'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Archive, Bell, Check, ChevronDown, ExternalLink, FileText, Loader2, Pencil, Plus, RefreshCw, Search, Send, Tag, Trash2, UserMinus, UserPlus, X } from 'lucide-react';
import { addAuthors, archivePaper, deletePaper, getPaper, listAuthorCandidates, notifyReviewers, removeAuthor, retryAiReview, retryFormatReferenceCheck, startReview, updatePaperMeta, type Paper, type CitationCheckResults, type UserBrief, REVIEWER_STATUS_LABEL } from '@/lib/papers';
import { getPaperParse, getRecommendations, listPaperTags, createPaperTag, deletePaperTag, setPaperVenue, getVenue, updateFormatSpec, updateReferenceSpec, type PaperParseOut, type PaperRecommendationsOut, type PaperTagOut, type VenueRecommendationItem, type VenueDetailOut } from '@/lib/api';
import { VenueSelector } from '@/components/venues/VenueSelector';
import { CreateVenueModal } from '@/components/venues/CreateVenueModal';
import { StatusProgressBar, STATUS_TO_STAGE_IDX } from './StatusProgressBar';
import { ReviewerStatusList } from './ReviewerStatusList';
import { ReviewerAssignPanel } from './ReviewerAssignPanel';
import { ReviewPanel } from './ReviewPanel';
import { RatingPanel } from './RatingPanel';
import { ChecklistPanel } from './ChecklistPanel';
import { ConvertPaperPanel } from './ConvertPaperPanel';
import { ActivityFeed } from './ActivityFeed';
import { RestartRoundButton } from './RestartRoundButton';
import { useTheme } from 'next-themes';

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
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmHardDelete, setConfirmHardDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [showAddReviewer, setShowAddReviewer] = useState(false);
  const cachedParse = paper.paper_parse_cache as PaperParseOut | null | undefined;
  const [paperParse, setPaperParse] = useState<PaperParseOut | null>(cachedParse ?? null);

  const currentStageIdx = STATUS_TO_STAGE_IDX[paper.status] ?? 0;

  const [activeStageIdx, setActiveStageIdx] = useState(currentStageIdx);

  // run_id stored when the user clicks "Run again"; cleared when a newer run arrives
  const [checkRunIdBeforeRerun, setCheckRunIdBeforeRerun] = useState<number | null>(null);
  const isRerunningCheck = checkRunIdBeforeRerun !== null &&
    (paper.citation_check_results?.run_id ?? 0) <= checkRunIdBeforeRerun;
  const startRerunCheck = () =>
    setCheckRunIdBeforeRerun(paper.citation_check_results?.run_id ?? 0);

  // Clear rerun flag once a newer run_id arrives
  useEffect(() => {
    if (checkRunIdBeforeRerun !== null && (paper.citation_check_results?.run_id ?? 0) > checkRunIdBeforeRerun) {
      setCheckRunIdBeforeRerun(null);
    }
  }, [paper.citation_check_results?.run_id, checkRunIdBeforeRerun]);

  // Follow the paper when its status advances (or creation becomes complete)
  // Auto-advance only if the user is following along (on the stage that just
  // completed). If they navigated back to review a past stage, leave them there.
  // Exception: don't auto-advance past AI Review (stage 5) — user must proceed
  // manually so they can see the completion state.
  useEffect(() => {
    setActiveStageIdx(prev => {
      if (currentStageIdx > 5 && prev >= 5) return prev;
      return prev >= currentStageIdx - 1 ? currentStageIdx : prev;
    });
  }, [currentStageIdx]);

  useEffect(() => { onPaperChange(paper); }, [paper, onPaperChange]);

  useEffect(() => {
    if (cachedParse) return; // already seeded from cache
    let cancelled = false;
    getPaperParse(paper.id)
      .then((parsed) => {
        if (!cancelled) setPaperParse(parsed);
      })
      .catch(() => {/* leave null */});
    return () => { cancelled = true; };
  }, [paper.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Poll while format/reference check or AI review is running in the background.
  useEffect(() => {
    const shouldPoll =
      paper.status === 'CITATION_CHECK' ||
      paper.status === 'AI_REVIEW' ||
      isRerunningCheck ||
      (paper.status === 'REVIEW_IN_PROGRESS' && paper.meta.ai_review_started_at && !paper.meta.ai_review_done_at && !paper.meta.ai_review_error);
    if (!shouldPoll) return;
    let cancelled = false;
    const tick = async () => {
      try {
        const fresh = await getPaper(paper.id);
        if (!cancelled) setPaper(fresh);
      } catch { /* ignore */ }
    };
    const interval = setInterval(tick, 6000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [
    paper.id,
    paper.meta.ai_review_done_at,
    paper.meta.ai_review_error,
    paper.meta.ai_review_started_at,
    paper.status,
    isRerunningCheck,
  ]);

  const update = (next: Paper) => setPaper(next);

  const activeReviewers = paper.reviewers.filter(
    (r) => r.status === 'PENDING' || r.status === 'RESCHEDULED',
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pr-10">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white">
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
            confirmArchive ? (
              <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs">
                <span className="font-medium text-amber-700 dark:text-amber-300">Archive paper?</span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleteError(null);
                    setDeleting(true);
                    try {
                      await archivePaper(paper.id);
                      window.location.href = '/dashboard';
                    } catch (e) {
                      setDeleteError(e instanceof Error ? e.message : 'Archive failed');
                      setDeleting(false);
                    }
                  }}
                  className="rounded-md bg-amber-600 px-2 py-1 font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                >
                  {deleting ? 'Archiving…' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => { setConfirmArchive(false); setDeleteError(null); }}
                  className="rounded-md border border-neutral-300 dark:border-neutral-700 px-2 py-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  Cancel
                </button>
              </div>
            ) : confirmHardDelete ? (
              <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs">
                <span className="font-medium text-rose-700 dark:text-rose-300">Permanently delete? This cannot be undone.</span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleteError(null);
                    setDeleting(true);
                    try {
                      await deletePaper(paper.id);
                      window.location.href = '/dashboard';
                    } catch (e) {
                      setDeleteError(e instanceof Error ? e.message : 'Delete failed');
                      setDeleting(false);
                    }
                  }}
                  className="rounded-md bg-rose-600 px-2 py-1 font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                >
                  {deleting ? 'Deleting…' : 'Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => { setConfirmHardDelete(false); setDeleteError(null); }}
                  className="rounded-md border border-neutral-300 dark:border-neutral-700 px-2 py-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmArchive(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
                  aria-label="Archive paper"
                >
                  <Archive size={13} />
                  Archive
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmHardDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-500/15 dark:text-rose-300"
                  aria-label="Delete paper permanently"
                >
                  <Trash2 size={13} />
                  Delete
                </button>
              </div>
            )
          )}
        </div>
      </header>

      {deleteError && (
        <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
          {deleteError}
        </p>
      )}

      <StatusProgressBar
        status={paper.status}
        activeIdx={activeStageIdx}
        onStageClick={setActiveStageIdx}
        currentOverride={currentStageIdx}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <PaperPreview paper={paper} parse={paperParse} myDeadline={myReviewer?.deadline} />

        <div className="space-y-5">
          <StagePanel
            stage={activeStageIdx}
            currentStageIdx={currentStageIdx}
            paper={paper}
            role={role}
            isHost={isHost}
            myReviewer={myReviewer}
            update={update}
            activeReviewers={activeReviewers}
            showAddReviewer={showAddReviewer}
            setShowAddReviewer={setShowAddReviewer}
            retrying={retrying}
            setRetrying={setRetrying}
            isRerunningCheck={isRerunningCheck}
            startRerunCheck={startRerunCheck}
          />

          {(paper.status === 'READY_TO_SUBMIT' || paper.round > 1) && (
            <ConvertPaperPanel paper={paper} />
          )}

          {/* Always-visible: notify panel for authors in REVIEW_IN_PROGRESS */}
          {role === 'author' && paper.status === 'REVIEW_IN_PROGRESS' && (
            <NotifyReviewersPanel paper={paper} />
          )}

          {role === 'host' && (
            <>
              <AddAuthorsPanel paper={paper} onUpdated={update} />
              <RemoveAuthorsPanel
                paper={paper}
                currentUserId={currentUserId}
                onUpdated={update}
              />
            </>
          )}

          {/* Previous round reviewers — hidden on the Creation stage */}
          {paper.previous_round_reviewers.length > 0 && activeStageIdx > 0 && (
            <PreviousRoundReviewers paper={paper} />
          )}

          {/* Reviewer self-service — visible at any stage after WAITING and after IN_PROGRESS */}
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

// ── StagePanel ────────────────────────────────────────────────────────────────

type StagePanelProps = {
  stage: number;
  currentStageIdx: number;
  paper: Paper;
  role: Role;
  isHost: boolean;
  myReviewer: ReturnType<Paper['reviewers']['find']>;
  update: (p: Paper) => void;
  activeReviewers: Paper['reviewers'];
  showAddReviewer: boolean;
  setShowAddReviewer: (v: boolean) => void;
  retrying: boolean;
  setRetrying: (v: boolean) => void;
  isRerunningCheck: boolean;
  startRerunCheck: () => void;
};

function StagePanel({
  stage,
  currentStageIdx,
  paper,
  role,
  isHost,
  myReviewer,
  update,
  activeReviewers,
  showAddReviewer,
  setShowAddReviewer,
  retrying,
  setRetrying,
  isRerunningCheck,
  startRerunCheck,
}: StagePanelProps) {
  switch (stage) {
    // ── 0: Creation ──────────────────────────────────────────────────────────
    case 0:
      return (
        <>
          <PrimarySection title="Creation">
            <div className="space-y-2 text-sm">
              <p><span className="text-neutral-500">Project URL</span></p>
              <a href={paper.overleaf_url} target="_blank" rel="noreferrer"
                 className="break-all text-primary hover:underline text-xs font-mono">
                {paper.overleaf_url}
              </a>
              <div className="flex flex-wrap gap-2 pt-1">
                <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 text-xs text-emerald-700 dark:text-emerald-300">✓ Invite accepted</span>
                <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 text-xs text-emerald-700 dark:text-emerald-300">✓ Project cloned</span>
              </div>
            </div>
          </PrimarySection>
          <SuggestionsPanel paper={paper} onUpdate={update} />
        </>
      );

    // ── 1: Awaiting Reviewers ────────────────────────────────────────────────
    case 1:
      return (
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
            </PrimarySection>
          )}

          {paper.reviewers.length === 0 && role !== 'host' && (
            <Idle text="Waiting for the host to assign reviewers." />
          )}

          {myReviewer && role === 'reviewer' && (
            <PrimarySection title="Your assignment">
              <ReviewPanel paper={paper} reviewer={myReviewer} onUpdated={update} />
            </PrimarySection>
          )}
        </>
      );

    // ── 2: In Review ─────────────────────────────────────────────────────────
    case 2:
      return (
        <>
          {myReviewer && role === 'reviewer' && (
            <PrimarySection title="Your review" subtitle="Open Overleaf, leave comments, then finish your review.">
              <ReviewPanel paper={paper} reviewer={myReviewer} onUpdated={update} />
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
        </>
      );

    // ── 3: Rate Reviewers ────────────────────────────────────────────────────
    case 3:
      return (
        <>
          {currentStageIdx < 3
            ? <Idle text="Reviewer ratings open after all reviewer feedback is complete." />
            : (
              <>
                {(role === 'author' || role === 'host') ? (
                  <PrimarySection
                    title="Rate reviewers"
                    subtitle="A 1–5 rating and a short reason are required for each reviewer. Format and reference checks start once every author has rated."
                  >
                    <RatingPanel paper={paper} onSubmitted={update} />
                  </PrimarySection>
                ) : (
                  <Idle text="Authors are rating reviewers before format and reference checks begin." />
                )}
                <PrimarySection title="Reviewers">
                  <ReviewerStatusList paper={paper} isHost={isHost} onChange={update} />
                </PrimarySection>
              </>
            )
          }
        </>
      );

    // ── 4: Format & Reference Check ──────────────────────────────────────────
    case 4:
      return (
        <>
          {currentStageIdx < 4
            ? <Idle text="Format and reference checks will run automatically once reviewer ratings are complete." />
            : (
              <>
                {paper.status === 'CITATION_CHECK' && !paper.citation_check_results && !isRerunningCheck && (
                  <Spinner label="Running format and reference checks…" />
                )}
                <CitationCheckResultsPanel
                  results={paper.citation_check_results ?? null}
                  rerunning={isRerunningCheck}
                  onRetry={role === 'host'
                    ? async () => { startRerunCheck(); update(await retryFormatReferenceCheck(paper.id)); }
                    : undefined}
                />
              </>
            )
          }
        </>
      );

    // ── 5: AI Review ─────────────────────────────────────────────────────────
    case 5: {
      const aiDone = currentStageIdx > 5;

      if (currentStageIdx < 5) {
        return <Idle text="AI review will begin once authors have rated reviewers." />;
      }

      if (aiDone) {
        return (
          <PrimarySection title="AI review complete">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
                <Check size={15} />
                <span>The AI reviewer has left comments on your Overleaf project.</span>
              </div>
              {              (role === 'host' || role === 'author') && (
                <button
                  type="button"
                  disabled={retrying}
                  onClick={async () => {
                    setRetrying(true);
                    try { const fresh = await retryAiReview(paper.id); update(fresh); }
                    finally { setRetrying(false); }
                  }}
                  className="flex items-center gap-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 px-2.5 py-1 text-xs text-neutral-500 hover:border-primary hover:text-primary transition disabled:opacity-50"
                >
                  <RefreshCw size={11} className={retrying ? 'animate-spin' : ''} />
                  {retrying ? 'Running…' : 'Run again'}
                </button>
              )}
            </div>
          </PrimarySection>
        );
      }

      return (
        <PrimarySection title={paper.meta.ai_review_error ? 'AI review failed' : 'AI review running'}>
          {paper.meta.ai_review_error ? (
            <div className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
              <p className="font-medium">AI review failed</p>
              <p className="mt-0.5">{paper.meta.ai_review_error}</p>
              {(role === 'host' || role === 'author') && (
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
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-sm text-neutral-600 dark:text-neutral-300">
                <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                The AI reviewer is leaving comments on your Overleaf project.
              </div>
              {              (role === 'host' || role === 'author') && (
                <button
                  type="button"
                  disabled={retrying}
                  onClick={async () => {
                    setRetrying(true);
                    try { const fresh = await retryAiReview(paper.id); update(fresh); }
                    finally { setRetrying(false); }
                  }}
                  className="flex items-center gap-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 px-2.5 py-1 text-xs text-neutral-500 hover:border-primary hover:text-primary transition disabled:opacity-50"
                >
                  <RefreshCw size={11} className={retrying ? 'animate-spin' : ''} />
                  {retrying ? 'Running…' : 'Run again'}
                </button>
              )}
            </div>
          )}
        </PrimarySection>
      );
    }

    // ── 6: Checklist ─────────────────────────────────────────────────────────
    case 6:
      return (
        <PrimarySection title="Pre-submission checklist" subtitle="Confirm each item before marking the paper ready.">
          {role === 'author' || role === 'host' ? (
            <ChecklistPanel paper={paper} onUpdated={update} />
          ) : (
            <Idle text="Authors are completing the checklist." />
          )}
        </PrimarySection>
      );

    // ── 7: Ready ─────────────────────────────────────────────────────────────
    case 7:
      return (
        <PrimarySection title="Ready to submit">
          <p className="text-sm text-neutral-700 dark:text-neutral-200">
            All steps are complete. Submit the paper to your venue, or start a new round if revisions are needed.
          </p>
        </PrimarySection>
      );

    default:
      return null;
  }
}

// ── Sub-components ──────────────────────────────────────────────────────────

function PaperPreview({ paper, parse, myDeadline }: { paper: Paper; parse: PaperParseOut | null; myDeadline?: string | null }) {
  const title = parse?.title?.trim() || paper.title || 'Untitled — pending scrape';
  const tagLabel = paper.meta.tag?.trim();
  const typeLabel = paper.meta.paper_type?.trim();
  const normalizedTag = tagLabel?.toLowerCase();
  const normalizedType = typeLabel?.toLowerCase().replaceAll('_', ' ');
  const descriptor =
    normalizedTag === 'research' && normalizedType === 'academic research'
      ? 'Academic Research'
      : [tagLabel, typeLabel].filter(Boolean).join(' · ') || 'Academic Research Paper';
  const sectionNames = (
    parse?.section_names?.length ? parse.section_names : [
      'Abstract',
      'Introduction',
      'Related Work',
      'Methodology',
      'Experiments',
      'Results & Discussion',
      'Conclusion',
      'References',
    ]
  ).filter((section) => {
    const normalizedSection = section.trim().toLowerCase();
    if (parse?.abstract?.trim() && normalizedSection === 'abstract') return false;
    if (normalizedSection === 'unsectioned content') return false;
    return true;
  }).slice(0, 8);
  return (
    <aside className="lg:sticky lg:top-2 lg:self-start">
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 p-3">
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-5 py-6 shadow-sm">
          <div className="mb-5 text-center">
            <h1 className="font-serif text-[15px] font-semibold leading-snug text-neutral-900 dark:text-neutral-100">
              {title}
            </h1>
            {paper.authors.length > 0 && (
              <p className="mt-2 text-[11px] text-neutral-600 dark:text-neutral-300">
                {paper.authors.map((a) => a.display_name).join(', ')}
              </p>
            )}
            <p className="mt-1.5 text-[9px] uppercase tracking-widest text-neutral-400">
              {descriptor}
            </p>
            {(myDeadline ?? paper.meta.global_deadline) && (
              <p className="mt-2 inline-block rounded-md bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-400">
                Due {myDeadline ?? paper.meta.global_deadline}
              </p>
            )}
          </div>
          <div className="space-y-3.5">
            {parse?.abstract?.trim() ? (
              <PreviewSection title="Abstract">
                {parse.abstract.trim()}
              </PreviewSection>
            ) : null}
            {sectionNames.map((section, idx) => (
              <RedactedSection key={`${section}-${idx}`} title={section} variant={idx} />
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}

function PreviewSection({ title, children }: { title: string; children: string }) {
  return (
    <div>
      <h2 className="mb-1.5 text-[9px] font-bold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
        {title}
      </h2>
      <p className="line-clamp-6 text-[11px] leading-5 text-neutral-600 dark:text-neutral-300">
        {children}
      </p>
    </div>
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
  const eligibleReviewers = paper.reviewers.filter((reviewer) => reviewer.status !== 'DECLINED');

  const toggleId = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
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
                        r.status === 'COMPLETED' ? 'text-emerald-600 dark:text-emerald-400'
                        : r.status === 'DECLINED' ? 'text-rose-500 dark:text-rose-400'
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

function AddAuthorsPanel({ paper, onUpdated }: { paper: Paper; onUpdated: (paper: Paper) => void }) {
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
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load candidates');
        }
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
      setCandidates(null);
      setConfirming(false);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add authors');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedNames = candidates
    ? candidates.filter((candidate) => selectedIds.has(candidate.id)).map((candidate) => candidate.display_name)
    : [];

  return (
    <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-neutral-900/40">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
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
              Use sparingly. Adding an author after the paper exists grants them author-level access.
              Anyone actively reviewing this paper is hidden and cannot be added.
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
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {candidates.map((candidate) => (
                <label key={candidate.id} className="flex cursor-pointer items-center gap-2.5 group">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(candidate.id)}
                    onChange={() => toggleId(candidate.id)}
                    className="h-3.5 w-3.5 rounded border-neutral-300 dark:border-neutral-600 accent-primary"
                  />
                  <span className="text-sm text-neutral-800 dark:text-neutral-200 group-hover:text-neutral-900 dark:group-hover:text-neutral-100">
                    {candidate.display_name}
                  </span>
                  {candidate.email && (
                    <span className="truncate text-[11px] text-neutral-400">{candidate.email}</span>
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
            <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-3 text-xs">
              <p className="font-medium text-amber-800 dark:text-amber-200">
                Add {selectedIds.size} author{selectedIds.size !== 1 ? 's' : ''}
                {selectedNames.length > 0 && ` — ${selectedNames.join(', ')}`}?
              </p>
              <p className="text-amber-800/80 dark:text-amber-200/80">
                They will gain full author access and receive a notification email.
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
                {selectedIds.size > 0 ? `${selectedIds.size} selected` : 'Select one or more lab members'}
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

function RemoveAuthorsPanel({
  paper,
  currentUserId,
  onUpdated,
}: {
  paper: Paper;
  currentUserId: string;
  onUpdated: (paper: Paper) => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Hide the host (current user) — they can't remove themselves.
  const removable = paper.authors.filter((author) => author.id !== currentUserId);

  const handleRemove = async (authorId: string) => {
    setError(null);
    setRemovingId(authorId);
    try {
      const updated = await removeAuthor(paper.id, authorId);
      onUpdated(updated);
      setConfirmId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove author');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-neutral-900/40">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between px-5 py-3 text-left text-neutral-500 transition hover:text-neutral-800 dark:hover:text-neutral-200"
      >
        <div className="flex items-center gap-2">
          <UserMinus size={13} />
          <span className="text-xs font-semibold uppercase tracking-wide">Remove authors</span>
        </div>
        <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="border-t border-neutral-200 dark:border-neutral-800 px-5 py-4 space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <p>
              Removing an author revokes their author-level access to this paper.
              They will be notified by email.
            </p>
          </div>

          {error && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
              {error}
            </p>
          )}

          {removable.length === 0 ? (
            <p className="rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-6 text-center text-sm text-neutral-500">
              No authors to remove.
            </p>
          ) : (
            <div className="space-y-2">
              {removable.map((author) => {
                const isConfirming = confirmId === author.id;
                const isRemoving = removingId === author.id;
                return (
                  <div
                    key={author.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 dark:border-neutral-800 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm text-neutral-800 dark:text-neutral-200">
                        {author.display_name}
                      </p>
                      {author.email && (
                        <p className="truncate text-[11px] text-neutral-400">{author.email}</p>
                      )}
                    </div>
                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isRemoving}
                          onClick={() => handleRemove(author.id)}
                          className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                        >
                          {isRemoving ? 'Removing…' : 'Confirm remove'}
                        </button>
                        <button
                          type="button"
                          disabled={isRemoving}
                          onClick={() => setConfirmId(null)}
                          className="rounded-md border border-neutral-300 dark:border-neutral-700 px-2.5 py-1 text-[11px] hover:bg-neutral-100 dark:hover:bg-neutral-800"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setConfirmId(author.id);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/5 px-2.5 py-1 text-[11px] font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/10"
                      >
                        <UserMinus size={12} />
                        Remove
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function PreviousRoundReviewers({ paper }: { paper: Paper }) {
  const [open, setOpen] = useState(false);
  const byRound = paper.previous_round_reviewers.reduce<
    Record<number, typeof paper.previous_round_reviewers>
  >((acc, reviewer) => {
    acc[reviewer.round] = [...(acc[reviewer.round] ?? []), reviewer];
    return acc;
  }, {});
  const previousRoundCount = Math.max(paper.round - 1, 0);
  const reviewerCount = paper.previous_round_reviewers.length;
  const rounds = Array.from({ length: previousRoundCount }, (_, index) => index + 1);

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
        {rounds.map((round) => (
          <div key={round} className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                Round {round}
              </p>
              <span className="text-[11px] text-neutral-400">
                {(byRound[round] ?? []).length} reviewer{(byRound[round] ?? []).length !== 1 ? 's' : ''}
              </span>
            </div>
            {(byRound[round] ?? []).length === 0 ? (
              <p className="rounded-lg border border-dashed border-neutral-300 px-4 py-4 text-sm text-neutral-500 dark:border-neutral-700 dark:text-neutral-400">
                No reviewers assigned in this round.
              </p>
            ) : (
              <div className="space-y-2">
              {byRound[round].map((item) => (
                <div
                  key={`${item.paper_id}-${item.reviewer.id}-${item.assigned_at}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200/80 bg-white/50 px-3 py-2 text-sm dark:border-neutral-800 dark:bg-neutral-950/30"
                >
                  <div>
                    <p className="font-medium text-neutral-900 dark:text-neutral-100">
                      {item.reviewer.display_name}
                    </p>
                    {item.reviewer.email && (
                      <p className="text-xs text-neutral-500">{item.reviewer.email}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
            )}
          </div>
        ))}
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

function PrimarySection({ title, subtitle, headerAction, children }: {
  title: string;
  subtitle?: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 p-6 shadow-sm">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">{title}</h2>
          {subtitle && <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{subtitle}</p>}
        </div>
        {headerAction}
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


// ── CitationCheckResultsPanel ────────────────────────────────────────────────

function CitationCheckResultsPanel({
  results,
  rerunning = false,
  onRetry,
}: {
  results: CitationCheckResults | null;
  rerunning?: boolean;
  onRetry?: () => Promise<void>;
}) {
  const retryBtn = onRetry ? (
    <button
      type="button"
      disabled={rerunning}
      onClick={onRetry}
      className="flex items-center gap-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 px-2.5 py-1 text-xs text-neutral-500 hover:border-primary hover:text-primary transition disabled:opacity-50"
    >
      <RefreshCw size={11} className={rerunning ? 'animate-spin' : ''} />
      {rerunning ? 'Running…' : 'Run again'}
    </button>
  ) : null;

  if (rerunning) {
    return (
      <PrimarySection title="Format & Reference Check">
        <div className="flex items-center gap-3 text-sm text-neutral-600 dark:text-neutral-300">
          <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          Running format and reference checks…
        </div>
      </PrimarySection>
    );
  }

  if (!results) {
    return (
      <PrimarySection title="Format & Reference Check">
        <div className="flex items-center justify-between">
          <p className="text-sm text-neutral-400 dark:text-neutral-500">No results yet — checks are running in the background.</p>
          {retryBtn}
        </div>
      </PrimarySection>
    );
  }

  if (results.status === 'failed') {
    return (
      <PrimarySection title="Format & Reference Check">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-red-600 dark:text-red-400">Check run failed — the paper will still proceed to review.</p>
          {retryBtn}
        </div>
      </PrimarySection>
    );
  }

  const sections: Array<{ label: string; report: CitationCheckResults['format'] }> = [
    { label: 'Format', report: results.format },
    { label: 'References', report: results.reference },
  ];

  return (
    <PrimarySection title="Format & Reference Check">
      <div className="space-y-3">
        {sections.map(({ label, report }) => {
          if (!report) return null;
          if (report.summary === 'timed_out') {
            return (
              <div key={label} className="rounded-lg border border-neutral-200 dark:border-neutral-700 overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
                  <span>{label}</span>
                  <span>⏱ Skipped — timed out</span>
                </div>
              </div>
            );
          }
          const errors = report.violations.filter(v => v.severity === 'ERROR');
          const warnings = report.violations.filter(v => v.severity === 'WARNING');
          const infos = report.violations.filter(v => v.severity === 'INFO');
          return (
            <div key={label} className="rounded-lg border border-neutral-200 dark:border-neutral-700 overflow-hidden">
              <div className={`flex items-center justify-between px-3 py-2 text-xs font-semibold ${report.is_compliant ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'}`}>
                <span>{label}</span>
                <span>{report.is_compliant ? '✓ Passed' : `${errors.length} error${errors.length !== 1 ? 's' : ''}${warnings.length > 0 ? `, ${warnings.length} warning${warnings.length !== 1 ? 's' : ''}` : ''}`}</span>
              </div>
              {report.violations.length > 0 && (
                <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {[...errors, ...warnings, ...infos].map((v, i) => (
                    <li key={i} className="px-3 py-2 text-xs">
                      <span className={`inline-block rounded px-1.5 py-0.5 font-medium mr-2 ${v.severity === 'ERROR' ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300' : v.severity === 'WARNING' ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300' : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500'}`}>
                        {v.severity}
                      </span>
                      {v.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
        <div className="flex items-center justify-between">
          {results.reference ? (
            <p className="text-xs text-neutral-400 dark:text-neutral-500">
              {results.reference.total_references ?? 0} references checked · {results.reference.references_with_issues ?? 0} with issues
            </p>
          ) : <span />}
          {retryBtn}
        </div>
      </div>
    </PrimarySection>
  );
}

// ── SuggestionsPanel ──────────────────────────────────────────────────────────
// Auto-runs on mount. Shows editable tag / type / venue fields with AI suggestions.

type SuggestionState = 'loading' | 'done' | 'error';

function SuggestionsPanel({ paper, onUpdate }: { paper: Paper; onUpdate: (p: Paper) => void }) {
  const cached = paper.ai_suggestions as PaperRecommendationsOut | null | undefined;
  const isEditable = paper.status === 'WAITING_FOR_REVIEW';

  const [state, setState] = useState<SuggestionState>(cached ? 'done' : 'loading');
  const [suggestions, setSuggestions] = useState<PaperRecommendationsOut | null>(cached ?? null);
  const [configureVenueId, setConfigureVenueId] = useState<number | null>(null);
  const [markingReady, setMarkingReady] = useState(false);
  const [readyError, setReadyError] = useState<string | null>(null);

  const hasTag = !!paper.meta.tag?.trim();
  const hasPaperType = !!paper.meta.paper_type?.trim();
  const hasVenue = paper.venue_id != null;
  const canMarkReady = isEditable && hasTag && hasPaperType && hasVenue;

  const handleReady = async () => {
    if (!canMarkReady || markingReady) return;
    setReadyError(null);
    setMarkingReady(true);
    try {
      const updated = await startReview(paper.id);
      onUpdate(updated);
    } catch (e) {
      setReadyError(e instanceof Error ? e.message : 'Failed to mark as ready');
    } finally {
      setMarkingReady(false);
    }
  };

  const run = async (force = false) => {
    setState('loading');
    try {
      const result = await getRecommendations(paper.id, undefined, force);
      setSuggestions(result);
      setState('done');
    } catch {
      setState('error');
    }
  };

  useEffect(() => {
    if (!cached) run();
  }, [paper.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveMetaFields = async (fields: { tag?: string | null; paper_type?: string | null }) => {
    const updated = await updatePaperMeta(paper.id, fields);
    onUpdate(updated);
  };

  // When configuring a venue, swap the section body for the inline config form
  if (configureVenueId != null) {
    return (
      <PrimarySection
        title="Configure Venue"
        subtitle="Edit format and reference specs for this venue."
        headerAction={
          <button type="button" onClick={() => setConfigureVenueId(null)}
            className="flex items-center gap-1.5 text-xs text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300">
            <X size={13} /> Back to suggestions
          </button>
        }
      >
        <VenueConfigForm venueId={configureVenueId} />
      </PrimarySection>
    );
  }

  const headerActions = (
    <button type="button" onClick={() => run(true)} disabled={state === 'loading' || !isEditable}
      className="flex items-center gap-1 text-xs text-neutral-400 hover:text-primary transition disabled:opacity-40 disabled:cursor-not-allowed">
      <RefreshCw size={11} className={state === 'loading' ? 'animate-spin' : ''} />
      {state === 'loading' ? 'Analysing…' : 'Re-run'}
    </button>
  );

  return (
    <PrimarySection title="Paper Setup" subtitle="Set the tag, type, and venue for this paper." headerAction={headerActions}>
      {state === 'error' && (
        <p className="mb-3 text-xs text-red-500 dark:text-red-400">
          Could not analyse paper.{' '}
          <button
            type="button"
            onClick={() => run(true)}
            disabled={!isEditable}
            className="underline disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Retry
          </button>
        </p>
      )}
      <div className="space-y-4">
        <TagSelectorField
          editable={isEditable}
          savedValue={paper.meta.tag ?? null}
          suggestion={state === 'done' ? (suggestions?.tag ?? null) : null}
          onSave={(v) => saveMetaFields({ tag: v })}
        />
        <PaperTypeDropdownField
          editable={isEditable}
          savedValue={paper.meta.paper_type ?? null}
          suggestion={state === 'done' ? (suggestions?.paper_type ?? null) : null}
          loading={state === 'loading'}
          onSave={(v) => saveMetaFields({ paper_type: v })}
        />
        <VenuePickerField
          editable={isEditable}
          paper={paper}
          venues={state === 'done' ? (suggestions?.venues ?? []) : []}
          loading={state === 'loading'}
          onUpdate={onUpdate}
          onConfigure={setConfigureVenueId}
        />
      </div>

      {isEditable && (
        <div className="mt-5 flex flex-col gap-2">
          {readyError && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">{readyError}</p>
          )}
          {!canMarkReady && (
            <p className="text-xs text-neutral-400 dark:text-neutral-500">
              Select a tag, paper type, and venue to continue.
            </p>
          )}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleReady}
              disabled={!canMarkReady || markingReady}
              className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {markingReady ? 'Starting…' : 'Ready →'}
            </button>
          </div>
        </div>
      )}

      {!isEditable && (
        <p className="mt-5 text-xs text-neutral-400 dark:text-neutral-500">
          Tag, paper type, and venue are locked for this round.
        </p>
      )}
    </PrimarySection>
  );
}



// ── PaperTypeDropdownField ───────────────────────────────────────────────────

const PAPER_TYPES: { value: string; label: string }[] = [
  { value: 'ACADEMIC_RESEARCH', label: 'Academic Research' },
  { value: 'SURVEY',            label: 'Survey'            },
  { value: 'CONFERENCE',        label: 'Conference'        },
  { value: 'WORKSHOP',          label: 'Workshop'          },
  { value: 'THESIS',            label: 'Thesis'            },
];

function PaperTypeDropdownField({
  editable,
  savedValue,
  suggestion,
  loading,
  onSave,
}: {
  editable: boolean;
  savedValue: string | null;
  suggestion: PaperRecommendationsOut['paper_type'] | null;
  loading: boolean;
  onSave: (v: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const savedLabel = PAPER_TYPES.find(t => t.value === savedValue)?.label ?? savedValue;
  const suggestedType = suggestion
    ? PAPER_TYPES.find(t => t.value === suggestion.paper_type)
    : null;
  const suggestionDiffersFromSaved = suggestedType && suggestedType.value !== savedValue;

  const handleSelect = async (value: string) => {
    setSaving(true);
    try { await onSave(value); setOpen(false); }
    finally { setSaving(false); }
  };

  return (
    <div>
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-400">Paper Type</p>

      {!open ? (
        <div className="space-y-1.5">
          {savedValue ? (
            <div className="flex items-center gap-1.5">
              <span className="rounded-full border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {savedLabel}
              </span>
              {editable && <button type="button" onClick={() => setOpen(true)}
                className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300">
                <Pencil size={11} />
              </button>}
            </div>
          ) : loading ? (
            <div className="flex items-center gap-1.5 text-xs text-neutral-400">
              <Loader2 size={11} className="animate-spin" /> Analysing…
            </div>
          ) : suggestedType ? (
            <div className="flex flex-wrap items-start gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-neutral-400">Suggested:</span>
                <span className="rounded-full border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  {suggestedType.label}
                </span>
                {editable && <button type="button" disabled={saving} onClick={() => handleSelect(suggestedType.value)}
                  className="flex items-center gap-1 rounded-md bg-primary px-2 py-0.5 text-[10px] font-medium text-white hover:bg-primary/90 disabled:opacity-40">
                  {saving ? <Loader2 size={9} className="animate-spin" /> : <Check size={9} />} Accept
                </button>}
              </div>
              {suggestion?.reason && <p className="w-full text-xs text-neutral-500 dark:text-neutral-400">{suggestion.reason}</p>}
            </div>
          ) : (
            <span className="text-xs text-neutral-400">Not set</span>
          )}

          {/* Show AI suggestion hint below saved chip when suggestion differs */}
          {savedValue && suggestionDiffersFromSaved && (
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-semibold uppercase tracking-wide text-primary/60">AI</span>
              <span className="text-[10px] text-neutral-400">suggests</span>
              {editable && <button type="button" disabled={saving} onClick={() => handleSelect(suggestedType!.value)}
                className="rounded-full border border-violet-300/60 dark:border-violet-700/60 bg-violet-50/60 dark:bg-violet-950/20 px-2 py-0.5 text-[10px] font-medium text-violet-600 dark:text-violet-400 hover:border-violet-400 hover:bg-violet-100 dark:hover:bg-violet-900/30 transition disabled:opacity-40">
                {suggestedType!.label}
              </button>}
            </div>
          )}

          {!loading && editable && (
            <button type="button" onClick={() => setOpen(true)}
              className="text-[10px] text-neutral-400 hover:text-primary underline">
              {savedValue ? 'Change type' : suggestedType ? 'Choose type' : 'Select type'}
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-2 space-y-0.5">
          <div className="flex items-center justify-between px-1 pb-1">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">Select type</p>
            <button type="button" onClick={() => setOpen(false)}
              className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300">
              <X size={13} />
            </button>
          </div>

          {/* AI suggestion pinned row */}
          {suggestedType && (
            <button type="button" onClick={() => handleSelect(suggestedType.value)} disabled={saving}
              className="w-full flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-2 text-left hover:bg-primary/10 transition disabled:opacity-50">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[9px] font-semibold uppercase tracking-wide text-primary/70 shrink-0">AI</span>
                <span className="text-xs font-medium text-primary truncate">{suggestedType.label}</span>
              </div>
              {savedValue === suggestedType.value
                ? <Check size={11} className="shrink-0 text-primary" />
                : <span className="shrink-0 text-[9px] text-primary/60">Accept</span>}
            </button>
          )}

          {suggestedType && <div className="my-0.5 border-t border-neutral-100 dark:border-neutral-800" />}

          {PAPER_TYPES.map(({ value, label }) => {
            const isSelected = savedValue === value;
            return (
              <button key={value} type="button" onClick={() => handleSelect(value)} disabled={saving}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition disabled:opacity-50 ${
                  isSelected
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-medium'
                    : 'hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                }`}>
                <span>{label}</span>
                {isSelected && <Check size={10} className="shrink-0 text-emerald-600 dark:text-emerald-400" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── TagSelectorField ─────────────────────────────────────────────────────────

function TagSelectorField({
  editable,
  savedValue,
  suggestion,
  onSave,
}: {
  editable: boolean;
  savedValue: string | null;
  suggestion: PaperRecommendationsOut['tag'] | null;
  onSave: (v: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [tags, setTags] = useState<PaperTagOut[]>([]);
  const [loadingTags, setLoadingTags] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Create-new flow
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creatingTag, setCreatingTag] = useState(false);

  const fetchTags = async () => {
    setLoadingTags(true);
    try { setTags(await listPaperTags()); } catch { /* ignore */ }
    finally { setLoadingTags(false); }
  };

  const handleOpen = () => {
    setOpen(true);
    setQuery('');
    setCreating(false);
    fetchTags();
  };

  const handleSelect = async (name: string) => {
    setSaving(true);
    try { await onSave(name); setOpen(false); }
    finally { setSaving(false); }
  };

const handleDeleteTag = async (e: React.MouseEvent, tag: PaperTagOut) => {
    e.stopPropagation();
    setDeletingId(tag.id);
    try {
      await deletePaperTag(tag.id);
      setTags(prev => prev.filter(t => t.id !== tag.id));
    } finally { setDeletingId(null); }
  };

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setCreatingTag(true);
    try {
      const tag = await createPaperTag(newName.trim(), newDesc.trim() || undefined);
      await onSave(tag.name);
      setOpen(false);
      setCreating(false);
      setNewName('');
      setNewDesc('');
    } finally { setCreatingTag(false); }
  };

  const filtered = query
    ? tags.filter(t => t.name.toLowerCase().includes(query.toLowerCase()))
    : tags;

  return (
    <div>
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-400">Tag</p>

      {savedValue && !open ? (
        <div className="flex items-center gap-1.5">
          <span className="flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/8 px-2.5 py-1 text-xs font-medium text-primary">
            <Tag size={10} />{savedValue}
          </span>
          {editable && <button type="button" onClick={handleOpen} title="Change tag"
            className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300">
            <Pencil size={11} />
          </button>}
        </div>
      ) : !open ? (
        <div className="flex flex-wrap items-start gap-2">
          {suggestion ? (
            <div className="flex flex-wrap items-start gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-neutral-400">Suggested:</span>
                <span className="flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/8 px-2.5 py-1 text-xs font-medium text-primary">
                  <Tag size={10} />{suggestion.tag_name}
                </span>
                {editable && <button type="button" disabled={saving} onClick={() => handleSelect(suggestion.tag_name)}
                  className="flex items-center gap-1 rounded-md bg-primary px-2 py-0.5 text-[10px] font-medium text-white hover:bg-primary/90 disabled:opacity-40">
                  {saving ? <Loader2 size={9} className="animate-spin" /> : <Check size={9} />} Accept
                </button>}
              </div>
              {suggestion.reason && <p className="w-full text-xs text-neutral-500 dark:text-neutral-400">{suggestion.reason}</p>}
            </div>
          ) : (
            <span className="text-xs text-neutral-400">Not set</span>
          )}
          {editable && <button type="button" onClick={handleOpen}
            className="text-[10px] text-neutral-400 hover:text-primary underline">
            {suggestion ? 'Choose tag' : 'Select tag'}
          </button>}
        </div>
      ) : (
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-3 space-y-2">
          {creating ? (
            <div className="space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">New tag</p>
              <input
                autoFocus
                value={newName}
                onChange={e => setNewName(e.target.value)}
                placeholder="Tag name…"
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <input
                value={newDesc}
                onChange={e => setNewDesc(e.target.value)}
                placeholder="Description (optional)…"
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCreating(false)}
                  className="rounded-lg border border-neutral-200 dark:border-neutral-700 px-2.5 py-1 text-xs text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800">
                  Cancel
                </button>
                <button type="button" onClick={handleCreate} disabled={creatingTag || !newName.trim()}
                  className="rounded-lg bg-primary px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40">
                  {creatingTag ? <Loader2 size={11} className="animate-spin" /> : 'Create & select'}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Search row */}
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setCreating(true)}
                  title="Create new tag"
                  className="flex shrink-0 items-center gap-1 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 px-2 py-1.5 text-[10px] font-medium text-neutral-500 hover:border-primary hover:text-primary transition">
                  <Plus size={11} /> New
                </button>
                <div className="relative flex-1">
                  <Search size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                  <input
                    autoFocus
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Search tags…"
                    className="w-full rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 pl-7 pr-2.5 py-1.5 text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
                <button type="button" onClick={() => setOpen(false)}
                  className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300">
                  <X size={13} />
                </button>
              </div>

              {/* AI suggestion */}
              {suggestion && (
                <button type="button" onClick={() => handleSelect(suggestion.tag_name)}
                  className="w-full flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-2 text-left hover:bg-primary/10 transition">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[9px] font-semibold uppercase tracking-wide text-primary/70 shrink-0">AI</span>
                    <span className="flex items-center gap-1 text-xs font-medium text-primary truncate">
                      <Tag size={10} />{suggestion.tag_name}
                    </span>
                  </div>
                  <Check size={11} className="shrink-0 text-primary" />
                </button>
              )}

              {/* Tag list */}
              <div className="max-h-44 overflow-y-auto space-y-0.5">
                {loadingTags ? (
                  <div className="flex items-center justify-center py-4 text-xs text-neutral-400 gap-1.5">
                    <Loader2 size={11} className="animate-spin" /> Loading…
                  </div>
                ) : filtered.length === 0 ? (
                  <p className="py-3 text-center text-xs text-neutral-400">
                    {query ? 'No matching tags' : 'No tags yet'}
                  </p>
                ) : (
                  filtered.map(tag => (
                    <div key={tag.id} className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 transition hover:bg-neutral-100 dark:hover:bg-neutral-800 ${
                      savedValue === tag.name ? 'bg-primary/5' : ''
                    }`}>
                      <button type="button" onClick={() => handleSelect(tag.name)}
                        className={`flex flex-1 items-center gap-2 text-left text-xs min-w-0 ${
                          savedValue === tag.name ? 'font-medium text-primary' : 'text-neutral-700 dark:text-neutral-300'
                        }`}>
                        <Tag size={10} className="shrink-0 opacity-50" />
                        <span className="flex-1 truncate">{tag.name}</span>
                        {savedValue === tag.name && <Check size={10} className="shrink-0 text-primary" />}
                      </button>
                      {!tag.is_system && (
                        <button type="button" onClick={e => handleDeleteTag(e, tag)}
                          disabled={deletingId === tag.id}
                          title="Delete tag"
                          className="shrink-0 opacity-0 group-hover:opacity-100 text-neutral-400 hover:text-rose-500 disabled:opacity-40 transition">
                          {deletingId === tag.id
                            ? <Loader2 size={10} className="animate-spin" />
                            : <Trash2 size={10} />}
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function VenuePickerField({ paper, venues, loading, onUpdate, onConfigure, editable }: {
  paper: Paper;
  venues: VenueRecommendationItem[];
  loading: boolean;
  onUpdate: (p: Paper) => void;
  onConfigure: (venueId: number) => void;
  editable: boolean;
}) {
  const { resolvedTheme } = useTheme();
  const darkMode = resolvedTheme === 'dark';
  const modalTheme = {
    bg: darkMode ? '#0e1216' : '#f0f2f4',
    surface: darkMode ? '#13181e' : '#ffffff',
    surfaceMuted: darkMode ? 'rgba(17,23,20,0.92)' : 'rgba(255,255,255,0.92)',
    text: darkMode ? '#f3f4f6' : '#111827',
    muted: darkMode ? '#9ca3af' : '#6b7280',
    border: darkMode ? 'rgba(42,47,44,0.9)' : 'rgba(229,231,235,0.9)',
    primary: darkMode ? '#4ade80' : '#47a141',
    secondary: '#0ea5e9',
    tertiary: '#0369a1',
    innerBg: darkMode ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
    deepLeaf: '#1c451c',
    chipBgHost: darkMode ? 'rgba(74,222,128,0.12)' : 'rgba(5,150,105,0.08)',
    chipBgAttendee: darkMode ? 'rgba(15,118,110,0.18)' : 'rgba(15,118,110,0.08)',
    hoverHost: darkMode ? 'rgba(74,222,128,0.08)' : 'rgba(47,125,50,0.05)',
    hoverAttendee: darkMode ? 'rgba(15,118,110,0.12)' : 'rgba(15,118,110,0.05)',
    danger: '#ef4444',
  };
  const [selecting, setSelecting] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [expandedDetail, setExpandedDetail] = useState<VenueDetailOut | null>(null);
  const [expandLoading, setExpandLoading] = useState(false);
  const [creatingForName, setCreatingForName] = useState<string | null>(null);
  const [createSeedName, setCreateSeedName] = useState('');
  const [createSeedDescription, setCreateSeedDescription] = useState('');

  const handleSelect = async (venueId: number) => {
    setSelecting(venueId);
    try {
      await setPaperVenue(paper.id, venueId);
      const fresh = await getPaper(paper.id);
      onUpdate(fresh);
    } finally {
      setSelecting(null);
    }
  };

  const handleVenueSelected = async () => {
    const fresh = await getPaper(paper.id);
    onUpdate(fresh);
  };

  const toggleExpand = async (venueId: number) => {
    if (expandedId === venueId) { setExpandedId(null); setExpandedDetail(null); return; }
    setExpandedId(venueId);
    setExpandedDetail(null);
    setExpandLoading(true);
    try { setExpandedDetail(await getVenue(venueId)); }
    finally { setExpandLoading(false); }
  };

  const openCreate = (name: string, description?: string) => {
    if (creatingForName === name) {
      setCreatingForName(null);
      return;
    }
    setCreateSeedName(name);
    setCreateSeedDescription(description ?? '');
    setCreatingForName(name);
  };

  const handleVenueCreated = async (created: VenueDetailOut) => {
    setCreatingForName(null);
    await setPaperVenue(paper.id, created.id);
    onUpdate(await getPaper(paper.id));
  };

  return (
    <div>
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-400">Venue</p>

      <div className="mb-3">
        <VenueSelector
          paperId={paper.id}
          selectedVenueId={paper.venue_id ?? null}
          labId={paper.lab_id}
          onVenueSelected={handleVenueSelected}
          disabled={!editable}
        />
      </div>

      {loading ? (
        <div className="flex items-center gap-1.5 text-xs text-neutral-400">
          <Loader2 size={11} className="animate-spin" /> Analysing…
        </div>
      ) : editable && venues.length > 0 && (
        <div className="space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">AI suggestions</p>
          {venues.map((v, i) => {
            const isSelected = paper.venue_id != null && paper.venue_id === v.venue_id;
            const isSelecting = v.venue_id != null && selecting === v.venue_id;
            const isExpanded = expandedId === v.venue_id && v.venue_id != null;
            const isCreating = creatingForName === v.name && v.venue_id == null;
            return (
              <div key={i} className={`rounded-xl border transition ${isSelected ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20' : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/40'}`}>
                <div className="flex items-start gap-2 px-3 py-2.5">
                  <span className="mt-0.5 shrink-0 flex h-4 w-4 items-center justify-center rounded-full bg-primary/10 text-[9px] font-bold text-primary">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[9px] font-semibold uppercase tracking-wide text-primary/60">AI</span>
                      <span className="text-xs font-medium text-neutral-900 dark:text-neutral-100">{v.name}</span>
                      {isSelected && <span className="rounded-full bg-emerald-100 dark:bg-emerald-900/40 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300">selected</span>}
                    </div>
                    <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">{v.reason}</p>
                    {(v.venue_url || v.template_url) && (
                      <div className="mt-1 flex flex-wrap gap-2">
                        {v.venue_url && <a href={v.venue_url} target="_blank" rel="noreferrer" className="text-[10px] text-primary hover:underline">Website ↗</a>}
                        {v.template_url && <a href={v.template_url} target="_blank" rel="noreferrer" className="text-[10px] text-primary hover:underline">Template ↗</a>}
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 flex items-center gap-1.5 pt-0.5">
                    {v.venue_id != null ? (
                      <>
                        <button type="button" onClick={() => toggleExpand(v.venue_id!)} className="rounded-md border border-neutral-200 dark:border-neutral-700 px-2 py-0.5 text-[10px] text-neutral-500 hover:border-primary hover:text-primary transition">
                          {isExpanded ? 'Hide' : 'Details'}
                        </button>
                        <button type="button" disabled={isSelecting || isSelected} onClick={() => handleSelect(v.venue_id!)}
                          className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium text-white transition disabled:opacity-50 ${isSelected ? 'bg-primary' : 'bg-primary/90 hover:bg-primary'}`}>
                          {isSelecting ? <Loader2 size={9} className="animate-spin" /> : <Check size={9} />}
                          {isSelected ? 'Selected' : 'Select'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openCreate(v.name, v.description)}
                        className={`rounded-md px-2 py-0.5 text-[10px] transition ${
                          isCreating
                            ? 'border border-neutral-200 dark:border-neutral-700 text-neutral-500 hover:border-neutral-400 hover:text-neutral-700'
                            : 'border border-dashed border-primary/40 text-primary/70 hover:border-primary hover:text-primary'
                        }`}
                      >
                        {isCreating ? 'Close' : '+ Create'}
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-neutral-100 dark:border-neutral-800 px-3 py-2.5">
                    {expandLoading && !expandedDetail ? (
                      <div className="flex items-center gap-1.5 text-xs text-neutral-400"><Loader2 size={10} className="animate-spin" /> Loading…</div>
                    ) : expandedDetail ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                          {([
                            ['Document class', expandedDetail.format_spec?.required_document_class],
                            ['Columns', expandedDetail.format_spec?.required_column_count],
                            ['Pages', (expandedDetail.format_spec?.min_pages != null || expandedDetail.format_spec?.max_pages != null) ? `${expandedDetail.format_spec?.min_pages ?? '?'}–${expandedDetail.format_spec?.max_pages ?? '?'}` : null],
                            ['Font size', expandedDetail.format_spec?.required_font_size_pt ? `${expandedDetail.format_spec.required_font_size_pt}pt` : null],
                            ['Citation', expandedDetail.reference_spec?.citation_ordering],
                            ['CrossRef', expandedDetail.reference_spec?.verify_via_crossref != null ? (expandedDetail.reference_spec.verify_via_crossref ? 'Yes' : 'No') : null],
                          ] as [string, string | number | null | undefined][]).map(([label, value]) => value != null ? (
                            <div key={label}><span className="text-neutral-400">{label}: </span><span className="font-medium text-neutral-700 dark:text-neutral-300">{String(value)}</span></div>
                          ) : null)}
                        </div>
                        <button type="button" onClick={() => onConfigure(expandedDetail.id)} className="text-[10px] text-primary hover:underline">
                          Configure →
                        </button>
                      </div>
                    ) : null}
                  </div>
                )}

                {isCreating && (
                  <CreateVenueModal
                    open
                    inline
                    theme={modalTheme}
                    labId={paper.lab_id}
                    initialName={createSeedName}
                    initialDescription={createSeedDescription}
                    onClose={() => setCreatingForName(null)}
                    onCreated={handleVenueCreated}
                  />
                )}

              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}

// ── VenueConfigForm ───────────────────────────────────────────────────────────
// Inline venue spec editor — rendered inside PrimarySection, no overlay.

const splitComma = (v: string) => v.split(',').map(s => s.trim()).filter(Boolean);

function VenueConfigForm({ venueId }: { venueId: number }) {
  const [venue, setVenue] = useState<VenueDetailOut | null>(null);
  const [loadingVenue, setLoadingVenue] = useState(true);

  // edit mode per section
  const [editingFormat, setEditingFormat] = useState(false);
  const [editingRef, setEditingRef] = useState(false);
  const [savingFormat, setSavingFormat] = useState(false);
  const [savingRef, setSavingRef] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // format spec fields
  const [docClass, setDocClass] = useState('');
  const [reqClassOpts, setReqClassOpts] = useState('');
  const [forbClassOpts, setForbClassOpts] = useState('');
  const [allowedClassOpts, setAllowedClassOpts] = useState('');
  const [reqPackages, setReqPackages] = useState('');
  const [forbPackages, setForbPackages] = useState('');
  const [fontSize, setFontSize] = useState('');
  const [columns, setColumns] = useState('');
  const [paperSize, setPaperSize] = useState('');
  const [minPages, setMinPages] = useState('');
  const [maxPages, setMaxPages] = useState('');
  const [minWords, setMinWords] = useState('');
  const [maxWords, setMaxWords] = useState('');
  const [minAbstractWords, setMinAbstractWords] = useState('');
  const [maxAbstractWords, setMaxAbstractWords] = useState('');
  const [minAuthors, setMinAuthors] = useState('');
  const [wordCountTarget, setWordCountTarget] = useState('BODY');
  const [includeRefs, setIncludeRefs] = useState(false);
  const [includeAppendices, setIncludeAppendices] = useState(false);
  const [includeFootnotes, setIncludeFootnotes] = useState(true);
  const [titleRequired, setTitleRequired] = useState(true);
  const [reqSections, setReqSections] = useState('');
  const [sectionOrder, setSectionOrder] = useState('');
  const [allowGeometry, setAllowGeometry] = useState(true);
  const [allowMargin, setAllowMargin] = useState(true);
  const [allowLineSpacing, setAllowLineSpacing] = useState(true);
  const [allowNegVspace, setAllowNegVspace] = useState(true);
  const [allowFontsize, setAllowFontsize] = useState(true);

  // reference spec fields
  const [citOrdering, setCitOrdering] = useState<string>('NONE');
  const [verifyCrossref, setVerifyCrossref] = useState(true);
  const [refDesc, setRefDesc] = useState('');
  const [styleIds, setStyleIds] = useState<number[]>([]);
  const [bibStyles, setBibStyles] = useState('');

  useEffect(() => {
    setLoadingVenue(true);
    getVenue(venueId).then((v) => {
      setVenue(v);
      populateFormat(v);
      populateRef(v);
    }).finally(() => setLoadingVenue(false));
  }, [venueId]); // eslint-disable-line react-hooks/exhaustive-deps

  function populateFormat(v: VenueDetailOut) {
    const f = v.format_spec;
    setDocClass(f?.required_document_class ?? '');
    setReqClassOpts(f?.required_class_options?.join(', ') ?? '');
    setForbClassOpts(f?.forbidden_class_options?.join(', ') ?? '');
    setAllowedClassOpts(f?.allowed_class_options?.join(', ') ?? '');
    setReqPackages(f?.required_packages?.join(', ') ?? '');
    setForbPackages(f?.forbidden_packages?.join(', ') ?? '');
    setFontSize(f?.required_font_size_pt?.toString() ?? '');
    setColumns(f?.required_column_count?.toString() ?? '');
    setPaperSize(f?.required_paper_size ?? '');
    setMinPages(f?.min_pages?.toString() ?? '');
    setMaxPages(f?.max_pages?.toString() ?? '');
    setMinWords(f?.min_words?.toString() ?? '');
    setMaxWords(f?.max_words?.toString() ?? '');
    setMinAbstractWords(f?.min_abstract_words?.toString() ?? '');
    setMaxAbstractWords(f?.max_abstract_words?.toString() ?? '');
    setMinAuthors(f?.min_authors?.toString() ?? '');
    setWordCountTarget(f?.word_count_target ?? 'BODY');
    setIncludeRefs(f?.include_references_in_word_count ?? false);
    setIncludeAppendices(f?.include_appendices_in_word_count ?? false);
    setIncludeFootnotes(f?.include_footnotes_in_word_count ?? true);
    setTitleRequired(f?.title_required ?? true);
    setReqSections(f?.required_sections?.join(', ') ?? '');
    setSectionOrder(f?.section_order?.join(', ') ?? '');
    setAllowGeometry(f?.allow_geometry_override ?? true);
    setAllowMargin(f?.allow_margin_setlength ?? true);
    setAllowLineSpacing(f?.allow_line_spacing_override ?? true);
    setAllowNegVspace(f?.allow_negative_vspace ?? true);
    setAllowFontsize(f?.allow_fontsize_override ?? true);
  }

  function populateRef(v: VenueDetailOut) {
    const r = v.reference_spec;
    setCitOrdering(r?.citation_ordering ?? 'NONE');
    setVerifyCrossref(r?.verify_via_crossref ?? true);
    setRefDesc(r?.description ?? '');
    setStyleIds(r?.accepted_styles?.map((s: { id: number }) => s.id) ?? []);
    setBibStyles(r?.accepted_bib_styles?.join(', ') ?? '');
  }

  const saveFormat = async () => {
    if (!venue) return;
    setSavingFormat(true); setSaveError(null);
    try {
      const updated = await updateFormatSpec(venue.id, {
        required_document_class: docClass.trim() || undefined,
        required_class_options: reqClassOpts ? splitComma(reqClassOpts) : undefined,
        forbidden_class_options: forbClassOpts ? splitComma(forbClassOpts) : undefined,
        allowed_class_options: allowedClassOpts ? splitComma(allowedClassOpts) : undefined,
        required_packages: reqPackages ? splitComma(reqPackages) : undefined,
        forbidden_packages: forbPackages ? splitComma(forbPackages) : undefined,
        required_font_size_pt: fontSize ? Number(fontSize) : undefined,
        required_column_count: columns ? Number(columns) : undefined,
        required_paper_size: paperSize.trim() || undefined,
        min_pages: minPages ? Number(minPages) : undefined,
        max_pages: maxPages ? Number(maxPages) : undefined,
        min_words: minWords ? Number(minWords) : undefined,
        max_words: maxWords ? Number(maxWords) : undefined,
        min_abstract_words: minAbstractWords ? Number(minAbstractWords) : undefined,
        max_abstract_words: maxAbstractWords ? Number(maxAbstractWords) : undefined,
        min_authors: minAuthors ? Number(minAuthors) : undefined,
        word_count_target: wordCountTarget,
        include_references_in_word_count: includeRefs,
        include_appendices_in_word_count: includeAppendices,
        include_footnotes_in_word_count: includeFootnotes,
        title_required: titleRequired,
        required_sections: reqSections ? splitComma(reqSections) : undefined,
        section_order: sectionOrder ? splitComma(sectionOrder) : undefined,
        allow_geometry_override: allowGeometry,
        allow_margin_setlength: allowMargin,
        allow_line_spacing_override: allowLineSpacing,
        allow_negative_vspace: allowNegVspace,
        allow_fontsize_override: allowFontsize,
      });
      setVenue(v => v ? { ...v, format_spec: updated } : v);
      setEditingFormat(false);
    } catch (e) { setSaveError(e instanceof Error ? e.message : 'Save failed'); }
    finally { setSavingFormat(false); }
  };

  const saveRef = async () => {
    if (!venue) return;
    setSavingRef(true); setSaveError(null);
    try {
      const updated = await updateReferenceSpec(venue.id, {
        citation_ordering: citOrdering,
        verify_via_crossref: verifyCrossref,
        description: refDesc.trim() || undefined,
        accepted_style_ids: styleIds,
        accepted_bib_styles: bibStyles ? splitComma(bibStyles) : [],
      });
      setVenue(v => v ? { ...v, reference_spec: updated } : v);
      setEditingRef(false);
    } catch (e) { setSaveError(e instanceof Error ? e.message : 'Save failed'); }
    finally { setSavingRef(false); }
  };

  const inp = 'w-full rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';
  const row = 'flex items-center justify-between gap-4 py-1.5 border-b border-neutral-100 dark:border-neutral-800 last:border-0';
  const lbl = 'text-xs text-neutral-400 shrink-0';
  const val = 'text-xs font-medium text-neutral-800 dark:text-neutral-200 text-right';
  const wordCountTargetLabel =
    wordCountTarget === 'BODY'
      ? 'Body only'
      : wordCountTarget === 'BODY_PLUS_ABSTRACT'
        ? 'Body + abstract'
        : 'Full text';
  const overallWordRange =
    venue?.format_spec?.min_words != null || venue?.format_spec?.max_words != null
      ? `${venue?.format_spec?.min_words ?? '?'}–${venue?.format_spec?.max_words ?? '?'}`
      : null;
  const abstractWordRange =
    venue?.format_spec?.min_abstract_words != null || venue?.format_spec?.max_abstract_words != null
      ? `${venue?.format_spec?.min_abstract_words ?? '?'}–${venue?.format_spec?.max_abstract_words ?? '?'}`
      : null;

  if (loadingVenue) {
    return <div className="flex items-center gap-2 text-sm text-neutral-400 py-4"><Loader2 size={13} className="animate-spin" /> Loading venue…</div>;
  }

  return (
    <div className="space-y-5">
          {saveError && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">{saveError}</p>}

          {/* Format Spec */}
          <section>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Format Spec</p>
              {!editingFormat ? (
                <button type="button" onClick={() => setEditingFormat(true)} className="flex items-center gap-1 text-[10px] text-primary hover:underline"><Pencil size={10} /> Edit</button>
              ) : (
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => { populateFormat(venue!); setEditingFormat(false); }} className="text-[10px] text-neutral-400 hover:text-neutral-600">Cancel</button>
                  <button type="button" onClick={saveFormat} disabled={savingFormat} className="flex items-center gap-1 rounded-md bg-primary px-2 py-0.5 text-[10px] font-medium text-white disabled:opacity-50">
                    {savingFormat ? <Loader2 size={9} className="animate-spin" /> : <Check size={9} />} Save
                  </button>
                </div>
              )}
            </div>

            {!editingFormat ? (
              <div className="space-y-3">
                {/* Document & Class */}
                <div className="rounded-xl border border-neutral-100 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {([
                    ['Document class', venue?.format_spec?.required_document_class],
                    ['Req. class opts', venue?.format_spec?.required_class_options?.join(', ')],
                    ['Forb. class opts', venue?.format_spec?.forbidden_class_options?.join(', ')],
                    ['Allowed class opts', venue?.format_spec?.allowed_class_options?.join(', ')],
                    ['Req. packages', venue?.format_spec?.required_packages?.join(', ')],
                    ['Forb. packages', venue?.format_spec?.forbidden_packages?.join(', ')],
                  ] as [string, string | number | null | undefined][]).map(([label, value]) => (
                    <div key={label} className={row}>
                      <span className={lbl}>{label}</span>
                      <span className={value != null && value !== '' ? val : 'text-xs text-neutral-300 dark:text-neutral-600 text-right'}>{value != null && value !== '' ? String(value) : '—'}</span>
                    </div>
                  ))}
                </div>
                {/* Layout */}
                <div className="rounded-xl border border-neutral-100 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {([
                    ['Font size', venue?.format_spec?.required_font_size_pt ? `${venue.format_spec.required_font_size_pt}pt` : null],
                    ['Columns', venue?.format_spec?.required_column_count],
                    ['Paper size', venue?.format_spec?.required_paper_size],
                  ] as [string, string | number | null | undefined][]).map(([label, value]) => (
                    <div key={label} className={row}>
                      <span className={lbl}>{label}</span>
                      <span className={value != null && value !== '' ? val : 'text-xs text-neutral-300 dark:text-neutral-600 text-right'}>{value != null && value !== '' ? String(value) : '—'}</span>
                    </div>
                  ))}
                </div>
                {/* Content Limits */}
                <div className="rounded-xl border border-neutral-100 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {([
                    ['Page range', (venue?.format_spec?.min_pages != null || venue?.format_spec?.max_pages != null) ? `${venue?.format_spec?.min_pages ?? '?'}–${venue?.format_spec?.max_pages ?? '?'}` : null],
                    ['Overall word range', overallWordRange],
                    ['Abstract word range', abstractWordRange],
                    ['Word count target', venue?.format_spec?.word_count_target ? wordCountTargetLabel : null],
                    ['Count refs', venue?.format_spec != null ? (venue.format_spec.include_references_in_word_count ? 'Yes' : 'No') : null],
                    ['Count appendices', venue?.format_spec != null ? (venue.format_spec.include_appendices_in_word_count ? 'Yes' : 'No') : null],
                    ['Count footnotes', venue?.format_spec != null ? (venue.format_spec.include_footnotes_in_word_count ? 'Yes' : 'No') : null],
                  ] as [string, string | number | null | undefined][]).map(([label, value]) => (
                    <div key={label} className={row}>
                      <span className={lbl}>{label}</span>
                      <span className={value != null && value !== '' ? val : 'text-xs text-neutral-300 dark:text-neutral-600 text-right'}>{value != null && value !== '' ? String(value) : '—'}</span>
                    </div>
                  ))}
                </div>
                {/* Authorship & Sections */}
                <div className="rounded-xl border border-neutral-100 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {([
                    ['Title required', venue?.format_spec != null ? (venue.format_spec.title_required ? 'Yes' : 'No') : null],
                    ['Min authors', venue?.format_spec?.min_authors && venue.format_spec.min_authors > 1 ? venue.format_spec.min_authors : null],
                    ['Req. sections', venue?.format_spec?.required_sections?.join(', ')],
                    ['Section order', venue?.format_spec?.section_order?.join(', ')],
                  ] as [string, string | number | null | undefined][]).map(([label, value]) => (
                    <div key={label} className={row}>
                      <span className={lbl}>{label}</span>
                      <span className={value != null && value !== '' ? val : 'text-xs text-neutral-300 dark:text-neutral-600 text-right'}>{value != null && value !== '' ? String(value) : '—'}</span>
                    </div>
                  ))}
                </div>
                {/* Override Permissions */}
                <div className="rounded-xl border border-neutral-100 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {([
                    ['Allow geometry', venue?.format_spec != null ? (venue.format_spec.allow_geometry_override ? 'Yes' : 'No') : null],
                    ['Allow margin', venue?.format_spec != null ? (venue.format_spec.allow_margin_setlength ? 'Yes' : 'No') : null],
                    ['Allow line spacing', venue?.format_spec != null ? (venue.format_spec.allow_line_spacing_override ? 'Yes' : 'No') : null],
                    ['Allow neg. vspace', venue?.format_spec != null ? (venue.format_spec.allow_negative_vspace ? 'Yes' : 'No') : null],
                    ['Allow fontsize', venue?.format_spec != null ? (venue.format_spec.allow_fontsize_override ? 'Yes' : 'No') : null],
                  ] as [string, string | null | undefined][]).map(([label, value]) => (
                    <div key={label} className={row}>
                      <span className={lbl}>{label}</span>
                      <span className={value != null ? val : 'text-xs text-neutral-300 dark:text-neutral-600 text-right'}>{value ?? '—'}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {[
                  ['Document class', docClass, setDocClass, 'e.g. IEEEtran, article'],
                  ['Required class options', reqClassOpts, setReqClassOpts, 'twocolumn, 10pt…'],
                  ['Forbidden class options', forbClassOpts, setForbClassOpts, ''],
                  ['Allowed class options', allowedClassOpts, setAllowedClassOpts, ''],
                  ['Required packages', reqPackages, setReqPackages, 'graphicx, amsmath…'],
                  ['Forbidden packages', forbPackages, setForbPackages, ''],
                  ['Paper size', paperSize, setPaperSize, 'letter, a4'],
                  ['Required sections', reqSections, setReqSections, 'Introduction, Methods, Results…'],
                  ['Section order', sectionOrder, setSectionOrder, 'Abstract, Introduction, Methods…'],
                ].map(([label, value, setter, placeholder]) => (
                  <div key={label as string}>
                    <p className="text-[10px] text-neutral-400 mb-1">{label as string}</p>
                    <input value={value as string} onChange={e => (setter as (v: string) => void)(e.target.value)} placeholder={placeholder as string} className={inp} />
                  </div>
                ))}
                <div className="grid grid-cols-4 gap-2">
                  {[['Font size (pt)', fontSize, setFontSize], ['Columns', columns, setColumns], ['Min pages', minPages, setMinPages], ['Max pages', maxPages, setMaxPages]].map(([label, value, setter]) => (
                    <div key={label as string}>
                      <p className="text-[10px] text-neutral-400 mb-1">{label as string}</p>
                      <input type="number" value={value as string} onChange={e => (setter as (v: string) => void)(e.target.value)} className={inp} />
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {[['Min authors', minAuthors, setMinAuthors]].map(([label, value, setter]) => (
                    <div key={label as string}>
                      <p className="text-[10px] text-neutral-400 mb-1">{label as string}</p>
                      <input type="number" value={value as string} onChange={e => (setter as (v: string) => void)(e.target.value)} className={inp} />
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-neutral-100 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 px-3 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400 mb-2">Word Count Rules</p>
                  <div className="grid grid-cols-2 gap-2">
                    {[['Overall min words', minWords, setMinWords], ['Overall max words', maxWords, setMaxWords], ['Abstract min words', minAbstractWords, setMinAbstractWords], ['Abstract max words', maxAbstractWords, setMaxAbstractWords]].map(([label, value, setter]) => (
                      <div key={label as string}>
                        <p className="text-[10px] text-neutral-400 mb-1">{label as string}</p>
                        <input type="number" value={value as string} onChange={e => (setter as (v: string) => void)(e.target.value)} className={inp} />
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-[10px] text-neutral-400">
                    Overall limits use the target below. Abstract limits are checked separately against the abstract only.
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-neutral-400 mb-1">Overall word count target</p>
                  <select value={wordCountTarget} onChange={e => setWordCountTarget(e.target.value)} className={inp}>
                    <option value="BODY">Body only</option>
                    <option value="BODY_PLUS_ABSTRACT">Body + Abstract</option>
                    <option value="FULL_TEXT">Full text</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <p className="text-[10px] text-neutral-400">Word count includes</p>
                  {([['References', includeRefs, setIncludeRefs], ['Appendices', includeAppendices, setIncludeAppendices], ['Footnotes', includeFootnotes, setIncludeFootnotes]] as [string, boolean, (v: boolean) => void][]).map(([label, checked, setter]) => (
                    <label key={label} className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={checked} onChange={e => setter(e.target.checked)} className="h-3.5 w-3.5 rounded accent-primary" />
                      <span className="text-xs text-neutral-600 dark:text-neutral-400">{label}</span>
                    </label>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <p className="text-[10px] text-neutral-400">Allow overrides</p>
                  {([['Geometry', allowGeometry, setAllowGeometry], ['Margin setlength', allowMargin, setAllowMargin], ['Line spacing', allowLineSpacing, setAllowLineSpacing], ['Negative vspace', allowNegVspace, setAllowNegVspace], ['Font size', allowFontsize, setAllowFontsize]] as [string, boolean, (v: boolean) => void][]).map(([label, checked, setter]) => (
                    <label key={label} className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={checked} onChange={e => setter(e.target.checked)} className="h-3.5 w-3.5 rounded accent-primary" />
                      <span className="text-xs text-neutral-600 dark:text-neutral-400">{label}</span>
                    </label>
                  ))}
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={titleRequired} onChange={e => setTitleRequired(e.target.checked)} className="h-3.5 w-3.5 rounded accent-primary" />
                  <span className="text-xs text-neutral-600 dark:text-neutral-400">Title required</span>
                </label>
              </div>
            )}
          </section>

          {/* Reference Spec */}
          <section>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Reference Spec</p>
              {!editingRef ? (
                <button type="button" onClick={() => setEditingRef(true)} className="flex items-center gap-1 text-[10px] text-primary hover:underline"><Pencil size={10} /> Edit</button>
              ) : (
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => { populateRef(venue!); setEditingRef(false); }} className="text-[10px] text-neutral-400 hover:text-neutral-600">Cancel</button>
                  <button type="button" onClick={saveRef} disabled={savingRef} className="flex items-center gap-1 rounded-md bg-primary px-2 py-0.5 text-[10px] font-medium text-white disabled:opacity-50">
                    {savingRef ? <Loader2 size={9} className="animate-spin" /> : <Check size={9} />} Save
                  </button>
                </div>
              )}
            </div>

            {!editingRef ? (
              <div className="rounded-xl border border-neutral-100 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800">
                {([
                  ['Citation ordering', venue?.reference_spec?.citation_ordering],
                  ['Verify via CrossRef', venue?.reference_spec?.verify_via_crossref != null ? (venue.reference_spec.verify_via_crossref ? 'Yes' : 'No') : null],
                  ['Description', venue?.reference_spec?.description],
                  ['Accepted bib styles', venue?.reference_spec?.accepted_bib_styles?.join(', ')],
                ] as [string, string | null | undefined][]).map(([label, value]) => (
                  <div key={label} className={row}>
                    <span className={lbl}>{label}</span>
                    <span className={value != null && value !== '' ? val : 'text-xs text-neutral-300 dark:text-neutral-600 text-right'}>
                      {value != null && value !== '' ? value : '—'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div>
                  <p className="text-[10px] text-neutral-400 mb-1">Citation ordering</p>
                  <select value={citOrdering} onChange={e => setCitOrdering(e.target.value)} className={inp}>
                    <option value="NONE">None</option>
                    <option value="NUMBERED">Numbered</option>
                    <option value="AUTHOR_YEAR">Author-Year</option>
                  </select>
                </div>
                <div>
                  <p className="text-[10px] text-neutral-400 mb-1">Description</p>
                  <input value={refDesc} onChange={e => setRefDesc(e.target.value)} placeholder="Optional notes…" className={inp} />
                </div>
                <div>
                  <p className="text-[10px] text-neutral-400 mb-1">Accepted bib styles <span className="text-neutral-300 dark:text-neutral-600">(comma-separated)</span></p>
                  <input value={bibStyles} onChange={e => setBibStyles(e.target.value)} placeholder="plain, abbrv, ieeetr…" className={inp} />
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={verifyCrossref} onChange={e => setVerifyCrossref(e.target.checked)} className="h-3.5 w-3.5 rounded accent-primary" />
                  <span className="text-xs text-neutral-600 dark:text-neutral-400">Verify references via CrossRef</span>
                </label>
              </div>
            )}
          </section>
    </div>
  );
}
