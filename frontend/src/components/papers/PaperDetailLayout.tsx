'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { deletePaper, getPaper, retryAiReview, type Paper } from '@/lib/papers';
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
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Forward updates to parent
  useEffect(() => {
    onPaperChange(paper);
  }, [paper, onPaperChange]);

  // Poll while AI is running so the UI advances automatically
  useEffect(() => {
    if (paper.status !== 'CITATION_CHECK' && paper.status !== 'AI_REVIEW') return;
    let cancelled = false;
    const tick = async () => {
      try {
        const fresh = await getPaper(paper.id);
        if (!cancelled) setPaper(fresh);
      } catch {
        /* ignore polling errors */
      }
    };
    const interval = setInterval(tick, 6000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [paper.id, paper.status]);

  const update = (next: Paper) => setPaper(next);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
            Round {paper.round}
          </p>
          <h1 className="mt-1 text-xl font-semibold text-neutral-900 dark:text-neutral-100">
            {paper.title || 'Untitled — pending scrape'}
          </h1>
          <a
            href={paper.overleaf_url}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-block break-all text-xs text-primary hover:underline"
          >
            {paper.overleaf_url}
          </a>
          {paper.authors.length > 0 && (
            <p className="mt-2 text-xs text-neutral-500">
              <span className="font-semibold">Authors:</span>{' '}
              {paper.authors.map((a) => a.display_name).join(', ')}
            </p>
          )}
        </div>
        <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
          {(role === 'host' || role === 'author') && paper.status === 'READY_TO_SUBMIT' && (
            <RestartRoundButton paper={paper} onRestarted={update} />
          )}
          {isHost && (
            confirmDelete ? (
              <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs">
                <span className="font-medium text-rose-700 dark:text-rose-300">
                  Delete paper permanently?
                </span>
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
                className="rounded-lg border border-rose-500/40 bg-rose-500/5 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/10"
              >
                Delete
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

      {paper.status === 'WAITING_FOR_REVIEW' && role === 'host' && (
        <Section title="Assign reviewers">
          <ReviewerAssignPanel paper={paper} onAssigned={update} />
        </Section>
      )}

      {paper.status === 'WAITING_FOR_REVIEW' && role !== 'host' && (
        <Idle text="Waiting for the host to assign reviewers." />
      )}

      {paper.status === 'REVIEW_IN_PROGRESS' && (
        <>
          {myReviewer && role === 'reviewer' && (
            <Section title="Your review">
              <ReviewPanel paper={paper} reviewer={myReviewer} onUpdated={update} />
            </Section>
          )}
          <Section title="Reviewers">
            <ReviewerStatusList paper={paper} isHost={isHost} onChange={update} />
          </Section>
        </>
      )}

      {paper.status === 'REVIEW_DONE' && (
        <>
          {(role === 'author' || role === 'host') && (
            <Section title="Rate reviewers">
              <RatingPanel paper={paper} onSubmitted={update} />
            </Section>
          )}
          <Section title="Reviewers">
            <ReviewerStatusList paper={paper} isHost={isHost} onChange={update} />
          </Section>
        </>
      )}

      {paper.status === 'CITATION_CHECK' && <Spinner label="Running citation check…" />}

      {paper.status === 'AI_REVIEW' && (
        <Section title="AI review running">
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
                    try {
                      const fresh = await retryAiReview(paper.id);
                      update(fresh);
                    } finally {
                      setRetrying(false);
                    }
                  }}
                  className="mt-2 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-white"
                >
                  {retrying ? 'Retrying…' : 'Retry AI review'}
                </button>
              )}
            </div>
          )}
        </Section>
      )}

      {paper.status === 'AI_CHECKLIST' && (
        <Section title="Pre-submission checklist">
          {role === 'author' || role === 'host' ? (
            <ChecklistPanel paper={paper} onUpdated={update} />
          ) : (
            <Idle text="Authors are completing the checklist." />
          )}
        </Section>
      )}

      {paper.status === 'READY_TO_SUBMIT' && (
        <Section title="Ready to submit">
          <p className="text-sm text-neutral-700 dark:text-neutral-200">
            All steps are complete. You can submit the paper to your venue, or
            start a new round if revisions are needed.
          </p>
        </Section>
      )}

      <Section title="Activity">
        <ActivityFeed scope={{ paperId: paper.id }} />
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-neutral-900/40 p-5">
      <h2 className="mb-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Idle({ text }: { text: string }) {
  return (
    <p className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-6 text-center text-sm text-neutral-500">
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
