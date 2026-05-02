'use client';

import { Check } from 'lucide-react';
import { type PaperStatus } from '@/lib/papers';

// Two display stages share WAITING_FOR_REVIEW, so we use a custom index map
// instead of the library's statusIndex.
const STAGES: { label: string }[] = [
  { label: 'Creation'               }, // 0 — done as soon as paper exists
  { label: 'Awaiting Reviewers'     }, // 1 — current while WAITING_FOR_REVIEW
  { label: 'Format & Reference Check' }, // 2 — CITATION_CHECK
  { label: 'In Review'              }, // 3 — REVIEW_IN_PROGRESS
  { label: 'AI Review'              }, // 4 — AI_REVIEW
  { label: 'Checklist'              }, // 5 — AI_CHECKLIST
  { label: 'Review Done'            }, // 6 — REVIEW_DONE
  { label: 'Ready'                  }, // 7 — READY_TO_SUBMIT
];

const STATUS_TO_IDX: Record<PaperStatus, number> = {
  WAITING_FOR_REVIEW: 1, // Creation(0) = done, Awaiting Reviewers(1) = current
  CITATION_CHECK:     2,
  REVIEW_IN_PROGRESS: 3,
  AI_REVIEW:          4,
  AI_CHECKLIST:       5,
  REVIEW_DONE:        6,
  READY_TO_SUBMIT:    8, // all 8 stages done (idx 7 < 8)
};

type Props = { status: PaperStatus };

export function StatusProgressBar({ status }: Props) {
  const current = STATUS_TO_IDX[status] ?? 1;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {STAGES.map(({ label }, idx) => {
        const isDone    = idx < current;
        const isCurrent = idx === current;

        const pill = isCurrent
          ? 'border-primary/60 bg-primary/10 text-primary'
          : isDone
          ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
          : 'border-neutral-200 dark:border-neutral-800 bg-transparent text-neutral-400 dark:text-neutral-600';

        const numBg = isCurrent
          ? 'bg-primary text-white'
          : isDone
          ? 'bg-emerald-500 text-white'
          : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-500 dark:text-neutral-400';

        return (
          <button
            key={label}
            type="button"
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-opacity hover:opacity-75 ${pill}`}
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
