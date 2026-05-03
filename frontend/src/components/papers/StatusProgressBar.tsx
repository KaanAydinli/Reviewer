'use client';

import { Check } from 'lucide-react';
import { type PaperStatus } from '@/lib/papers';

const STAGES: { label: string }[] = [
  { label: 'Creation'                 }, // 0 — WAITING_FOR_REVIEW (before Ready)
  { label: 'Format & Reference Check' }, // 1 — CITATION_CHECK (reviewer assign in parallel)
  { label: 'Awaiting Reviewers'       }, // 2 — implicit; completed once REVIEW_IN_PROGRESS
  { label: 'In Review'                }, // 3 — REVIEW_IN_PROGRESS
  { label: 'Rate Reviewers'           }, // 4 — RATE_REVIEWERS (authors score reviewers)
  { label: 'AI Review'                }, // 5 — AI_REVIEW
  { label: 'Checklist'                }, // 6 — AI_CHECKLIST
  { label: 'Review Done'              }, // 7 — REVIEW_DONE
  { label: 'Ready'                    }, // 8 — READY_TO_SUBMIT
];

export const STATUS_TO_STAGE_IDX: Record<PaperStatus, number> = {
  WAITING_FOR_REVIEW: 0,
  CITATION_CHECK:     1, // shows format check running + reviewer assign panel
  REVIEW_IN_PROGRESS: 3, // stages 1 & 2 both become "done"
  RATE_REVIEWERS:     4,
  AI_REVIEW:          5,
  AI_CHECKLIST:       6,
  REVIEW_DONE:        7,
  READY_TO_SUBMIT:    9, // 9 = all 9 stages done (max idx is 8)
};

type Props = {
  status: PaperStatus;
  activeIdx: number;        // which stage is currently selected for viewing
  onStageClick: (idx: number) => void;
  currentOverride?: number; // if set, overrides STATUS_TO_STAGE_IDX lookup
};

export function StatusProgressBar({ status, activeIdx, onStageClick, currentOverride }: Props) {
  const current = currentOverride ?? STATUS_TO_STAGE_IDX[status] ?? 1;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {STAGES.map(({ label }, idx) => {
        const isDone      = idx < current;
        const isCurrent   = idx === current;
        const isClickable = idx <= current;
        const isActive    = idx === activeIdx;

        const pill = isCurrent
          ? 'border-primary/60 bg-primary/10 text-primary'
          : isDone
          ? 'border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
          : 'border-neutral-200 dark:border-neutral-800 bg-transparent text-neutral-400 dark:text-neutral-600';

        const numBg = isCurrent
          ? 'bg-primary text-white'
          : isDone
          ? 'bg-sky-500 text-white'
          : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-500 dark:text-neutral-400';

        const ringClass = isActive
          ? 'ring-2 ring-offset-1 ring-current/40'
          : '';

        return (
          <button
            key={label}
            type="button"
            onClick={isClickable ? () => onStageClick(idx) : undefined}
            className={[
              'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-opacity',
              pill,
              ringClass,
              isClickable
                ? 'cursor-pointer hover:opacity-75'
                : 'cursor-default opacity-40',
            ].join(' ')}
          >
            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${numBg}`}>
              {isDone ? <Check size={8} strokeWidth={3} /> : <span>{idx + 1}</span>}
            </span>
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
