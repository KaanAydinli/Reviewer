'use client';

import { Check } from 'lucide-react';
import { type PaperStatus, statusIndex } from '@/lib/papers';

const STAGE_ORDER: PaperStatus[] = [
  'WAITING_FOR_REVIEW',
  'CITATION_CHECK',
  'REVIEW_IN_PROGRESS',
  'AI_REVIEW',
  'AI_CHECKLIST',
  'REVIEW_DONE',
  'READY_TO_SUBMIT',
];

const STAGE_LABEL: Record<PaperStatus, string> = {
  WAITING_FOR_REVIEW: 'Creation',
  CITATION_CHECK:     'Format & Reference Check',
  REVIEW_IN_PROGRESS: 'In Review',
  AI_REVIEW:          'AI Review',
  AI_CHECKLIST:       'Checklist',
  REVIEW_DONE:        'Review Done',
  READY_TO_SUBMIT:    'Ready',
};

type Props = { status: PaperStatus };

export function StatusProgressBar({ status }: Props) {
  const current = statusIndex(status);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {STAGE_ORDER.map((s, idx) => {
        const isDone    = idx < current;
        const isCurrent = idx === current;
        const isPending = idx > current;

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
            key={s}
            type="button"
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-opacity hover:opacity-75 ${pill}`}
          >
            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${numBg}`}>
              {isDone
                ? <Check size={8} strokeWidth={3} />
                : <span>{idx + 1}</span>
              }
            </span>
            <span>{STAGE_LABEL[s]}</span>
          </button>
        );
      })}
    </div>
  );
}
