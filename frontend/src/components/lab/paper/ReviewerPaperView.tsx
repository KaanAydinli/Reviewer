'use client';

import { useState, useEffect } from 'react';
import { ExternalLink, CheckCircle2, XCircle, Clock, ListChecks } from 'lucide-react';

type Reviewer = {
  name: string;
  avatar: string;
};

import { PaperStatusType } from './PaperDetailPanel';

type ReviewerPaperViewProps = {
  overleafUrl: string;
  status: PaperStatusType;
  reviewers: Reviewer[];
  onOpenChecklist: () => void;
  checklistOpen: boolean;
  onStatusChange?: (status: PaperStatusType) => void;
};

const statusConfig: Record<PaperStatusType, string> = {
  draft: 'bg-neutral-200 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-300',
  waiting_review: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400',
  in_progress: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
  review_done: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
  published: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400',
};

type ActionState = 'idle' | 'completed' | 'declined' | 'rescheduled';

const Divider = () => <div className="border-t border-border/60 my-4" />;

export function ReviewerPaperView({
  overleafUrl,
  status,
  reviewers,
  onOpenChecklist,
  checklistOpen,
  onStatusChange,
}: ReviewerPaperViewProps) {
  const [actionState, setActionState] = useState<ActionState>('idle');
  
  // Local state to simulate a backend update
  const [currentStatus, setCurrentStatus] = useState(status);

  // Sync with prop changes if parent forces an update
  useEffect(() => {
    setCurrentStatus(status);
  }, [status]);

  const handleStatusChange = (newStatus: PaperStatusType) => {
    // In a real app, this would be an API call
    setCurrentStatus(newStatus);
    onStatusChange?.(newStatus);
  };
   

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
          className={`capitalize text-xs font-semibold px-3 py-1 rounded-full w-fit ${statusConfig[currentStatus]}`}
        >
          {currentStatus.replace('_', ' ')}
        </span>
      </div>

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

        {/* Review action buttons */}
        {currentStatus === 'in_progress' ? (
          actionState === 'idle' ? (
            <>
              <button
                onClick={() => {
                  setActionState('completed');
                  handleStatusChange('review_done');
                }}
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
                onClick={() => {
                  setActionState('idle');
                  handleStatusChange('in_progress');
                }}
                className="text-xs text-muted-foreground hover:text-foreground underline text-center transition"
              >
                Undo
              </button>
            </>
          )
        ) : (
          <div className="flex items-center justify-center gap-2 bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 text-xs font-medium px-4 py-2.5 rounded-xl border border-border">
            Review Actions Unavailable
          </div>
        )}

        <Divider />

        {/* Checklist toggle */}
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
      </div>

      {/* Reviewers */}
      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">
          Reviewers
        </span>
        {reviewers.map((r, i) => (
          <div
            key={i}
            className="flex items-center gap-2.5 bg-muted/30 border border-border rounded-xl px-3 py-2"
          >
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-accent-foreground dark:to-accent flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
              {r.avatar}
            </div>
            <span className="text-xs text-foreground font-medium">{r.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
