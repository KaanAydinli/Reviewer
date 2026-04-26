'use client';

import { useEffect, useState } from 'react';
import { X, BookOpen, Clock, CheckCircle2, FileText, ChevronRight } from 'lucide-react';
import { getReviewerStats } from '@/lib/api';
import type { ReviewerInfo, ReviewerStats } from '@/lib/api';

type ReviewerProfilePanelProps = {
  reviewer: ReviewerInfo | null;
  onClose: () => void;
};

const statusColors: Record<string, { bg: string, text: string, dot: string }> = {
  draft: {
    bg: 'bg-neutral-100 dark:bg-neutral-800',
    text: 'text-neutral-500 dark:text-neutral-400',
    dot: 'bg-neutral-400',
  },
  reviewer_assignment: {
    bg: 'bg-blue-50 dark:bg-blue-900/20',
    text: 'text-blue-600 dark:text-blue-400',
    dot: 'bg-blue-400',
  },
  venue_decision: {
    bg: 'bg-violet-50 dark:bg-violet-900/20',
    text: 'text-violet-600 dark:text-violet-400',
    dot: 'bg-violet-400',
  },
  in_review: {
    bg: 'bg-amber-50 dark:bg-amber-900/20',
    text: 'text-amber-600 dark:text-amber-400',
    dot: 'bg-amber-400',
  },
  review_done: {
    bg: 'bg-indigo-50 dark:bg-indigo-900/20',
    text: 'text-indigo-600 dark:text-indigo-400',
    dot: 'bg-indigo-400',
  },
  accepted: {
    bg: 'bg-emerald-50 dark:bg-emerald-900/20',
    text: 'text-emerald-600 dark:text-emerald-400',
    dot: 'bg-emerald-400',
  },
  rejected: {
    bg: 'bg-red-50 dark:bg-red-900/20',
    text: 'text-red-600 dark:text-red-400',
    dot: 'bg-red-400',
  },
  change_required: {
    bg: 'bg-orange-50 dark:bg-orange-900/20',
    text: 'text-orange-600 dark:text-orange-400',
    dot: 'bg-orange-400',
  },
};

export function ReviewerProfilePanel({ reviewer, onClose }: ReviewerProfilePanelProps) {
  const [stats, setStats] = useState<ReviewerStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch stats whenever reviewer changes
  useEffect(() => {
    if (!reviewer) {
      setStats(null);
      return;
    }
    setLoading(true);
    setError(null);
    getReviewerStats(reviewer.id)
      .then(setStats)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load stats'))
      .finally(() => setLoading(false));
  }, [reviewer]);

  // Close on Escape
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const isOpen = !!reviewer;

  return (
    <>
      {/* Backdrop — only when open */}
      {isOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/30 backdrop-blur-[2px]"
          onClick={onClose}
        />
      )}

      {/* Slide-in drawer from the right */}
      <div
        className={`fixed top-0 right-0 h-full w-[360px] z-[70] bg-white dark:bg-neutral-950 border-l border-neutral-200 dark:border-neutral-800 shadow-2xl flex flex-col transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex-shrink-0">
          <div className="flex items-center gap-3">
            {reviewer && (
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary to-accent-foreground dark:to-accent flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
                {reviewer.avatar}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                {reviewer?.name ?? ''}
              </p>
              <p className="text-xs text-muted-foreground truncate">{reviewer?.email ?? ''}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 flex items-center justify-center text-neutral-500 dark:text-neutral-400 transition flex-shrink-0"
          >
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {loading && (
            <div className="flex flex-col items-center justify-center h-40 gap-3 text-muted-foreground">
              <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
              <p className="text-xs">Loading profile...</p>
            </div>
          )}

          {error && !loading && (
            <div className="p-5 text-center text-red-400 text-xs">
              <p>⚠ {error}</p>
              <p className="opacity-70 mt-1">Make sure the backend is running.</p>
            </div>
          )}

          {stats && !loading && (
            <div className="p-5 flex flex-col gap-6">

              {/* Stats row */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col items-center justify-center gap-1 bg-muted/30 border border-border rounded-2xl px-4 py-3">
                  <BookOpen size={15} className="text-primary mb-0.5" />
                  <span className="text-2xl font-bold text-foreground">{stats.active_paper_count}</span>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium text-center">
                    Active Papers
                  </span>
                </div>
                <div className="flex flex-col items-center justify-center gap-1 bg-muted/30 border border-border rounded-2xl px-4 py-3">
                  <FileText size={15} className="text-violet-500 mb-0.5" />
                  <span className="text-2xl font-bold text-foreground">{stats.papers.length}</span>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium text-center">
                    Total Assigned
                  </span>
                </div>
              </div>

              {/* Workload indicator */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground font-medium">Workload</span>
                  <span className="text-foreground font-semibold">
                    {stats.active_paper_count} active
                  </span>
                </div>
                <div className="w-full h-2 bg-neutral-200 dark:bg-neutral-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      stats.active_paper_count === 0
                        ? 'bg-emerald-400'
                        : stats.active_paper_count <= 2
                          ? 'bg-amber-400'
                          : 'bg-red-400'
                    }`}
                    style={{ width: `${Math.min((stats.active_paper_count / 5) * 100, 100)}%` }}
                  />
                </div>
                <p className="text-[10px] text-muted-foreground">
                  {stats.active_paper_count === 0
                    ? 'No active reviews — available'
                    : stats.active_paper_count <= 2
                      ? 'Light workload'
                      : stats.active_paper_count <= 4
                        ? 'Moderate workload'
                        : 'Heavy workload'}
                </p>
              </div>

              {/* Papers list */}
              <div className="flex flex-col gap-3">
                <span className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">
                  Assigned Papers
                </span>

                {stats.papers.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No papers assigned</p>
                ) : (
                  stats.papers.map((paper) => {
                    const sc = statusColors[paper.status] ?? statusColors.draft;
                    const isActive = !['accepted', 'rejected'].includes(paper.status);
                    return (
                      <div
                        key={paper.id}
                        className="flex items-start gap-3 p-3 rounded-2xl border border-border bg-neutral-50 dark:bg-neutral-900 hover:border-primary/30 transition-colors"
                      >
                        <div className="mt-0.5 flex-shrink-0">
                          {isActive ? (
                            <Clock size={13} className="text-amber-500" />
                          ) : (
                            <CheckCircle2 size={13} className="text-emerald-500" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-foreground leading-snug truncate">
                            {paper.title}
                          </p>
                          <div className="flex items-center gap-1.5 mt-1">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${sc.bg} ${sc.text}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${sc.dot}`} />
                              {paper.status}
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              {paper.reviewer_count} reviewer{paper.reviewer_count !== 1 ? 's' : ''}
                            </span>
                          </div>
                        </div>
                        <ChevronRight size={13} className="text-muted-foreground flex-shrink-0 mt-0.5" />
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
