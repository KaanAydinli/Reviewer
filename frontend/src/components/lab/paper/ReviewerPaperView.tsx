'use client';

import { useState, useEffect } from 'react';
import { ExternalLink, CheckCircle2, XCircle, Clock, ListChecks, BookOpen } from 'lucide-react';
import { getReviewerStats } from '@/lib/api';
import type { ReviewerInfo } from '@/lib/api';

type ReviewerPaperViewProps = {
  paperId: string;
  overleafUrl: string;
  status: 'draft' | 'waiting' | 'reviewing' | 'review_done' | 'published';
  reviewers: ReviewerInfo[];
  onOpenChecklist: () => void;
  checklistOpen: boolean;
  /** The ID of the current user acting as reviewer (for fetching their stats) */
  currentReviewerId?: string;
};

const statusConfig = {
  draft: 'bg-neutral-200 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300',
  waiting: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
  reviewing: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
  review_done: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400',
  published: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400',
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
  currentReviewerId = 'r1', // demo default
}: ReviewerPaperViewProps) {
  const [actionState, setActionState] = useState<ActionState>('idle');
  const [activePaperCount, setActivePaperCount] = useState<number | null>(null);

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
          {status}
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

        {/* Review action buttons & Checklist */}
        {status === 'draft' ? (
          <div className="flex flex-col gap-2 p-4 text-center bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl">
            <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">Review Suspended</span>
            <span className="text-[10px] text-amber-700/80 dark:text-amber-400/80">This paper has been reverted to draft. You cannot submit a review checklist until the authors move it back to reviewing.</span>
          </div>
        ) : actionState === 'idle' ? (
          <>
            <button
              onClick={() => setActionState('completed')}
              className="flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-green-400 hover:opacity-90 text-white text-xs font-medium px-4 py-2.5 rounded-xl transition-all duration-200 shadow-sm hover:shadow-md"
            >
              <CheckCircle2 size={13} />
              Complete Review
            </button>

            <button
              onClick={() => setActionState('declined')}
              className="flex items-center justify-center gap-2 text-sm font-medium px-4 py-2.5 rounded-xl border border-border bg-card hover:bg-muted/60 text-foreground text-xs transition-all duration-200"
            >
              <XCircle size={13} className="text-red-500" />
              Decline Review
            </button>

            <button
              onClick={() => setActionState('rescheduled')}
              className="flex items-center justify-center gap-2 text-sm font-medium px-4 py-2.5 rounded-xl border border-border bg-card hover:bg-muted/60 text-foreground text-xs transition-all duration-200"
            >
              <Clock size={13} className="text-amber-500" />
              Reschedule Review
            </button>
          </>
        ) : (
          <>
            <div
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium border ${
                actionState === 'completed'
                  ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                  : actionState === 'declined'
                    ? 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800'
                    : 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800'
              }`}
            >
              {actionState === 'completed' && (
                <>
                  <CheckCircle2 size={13} /> Review Completed
                </>
              )}
              {actionState === 'declined' && (
                <>
                  <XCircle size={13} /> Review Declined
                </>
              )}
              {actionState === 'rescheduled' && (
                <>
                  <Clock size={13} /> Review Rescheduled
                </>
              )}
            </div>
            <button
              onClick={() => setActionState('idle')}
              className="text-xs text-muted-foreground hover:text-foreground underline text-center transition"
            >
              Undo
            </button>
          </>
        )}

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
    </div>
  );
}
