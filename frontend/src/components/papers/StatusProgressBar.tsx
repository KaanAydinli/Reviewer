'use client';

import { STATUS_LABEL, STATUS_ORDER, type PaperStatus, statusIndex } from '@/lib/papers';

type Props = {
  status: PaperStatus;
};

export function StatusProgressBar({ status }: Props) {
  const current = statusIndex(status);

  return (
    <ol className="flex flex-wrap items-center gap-1 text-[11px]">
      {STATUS_ORDER.map((s, idx) => {
        const isDone = idx < current;
        const isCurrent = idx === current;
        const dotTone = isCurrent
          ? 'bg-primary'
          : isDone
          ? 'bg-emerald-500'
          : 'bg-neutral-300 dark:bg-neutral-700';
        const textTone = isCurrent
          ? 'text-primary font-semibold'
          : isDone
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-neutral-400 dark:text-neutral-500';

        return (
          <li key={s} className="flex items-center gap-1">
            <span
              className={`flex h-4 w-4 items-center justify-center rounded-full ${dotTone}`}
            >
              {isDone && (
                <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 text-white">
                  <path
                    d="M2.5 6.5l2.2 2.2L9.5 3.5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                </svg>
              )}
            </span>
            <span className={textTone}>{STATUS_LABEL[s]}</span>
            {idx < STATUS_ORDER.length - 1 && (
              <span className="mx-1 h-px w-3 bg-neutral-200 dark:bg-neutral-800" aria-hidden />
            )}
          </li>
        );
      })}
    </ol>
  );
}
