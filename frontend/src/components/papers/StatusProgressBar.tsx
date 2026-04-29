'use client';

import { STATUS_LABEL, STATUS_ORDER, type PaperStatus, statusIndex } from '@/lib/papers';

type Props = {
  status: PaperStatus;
};

export function StatusProgressBar({ status }: Props) {
  const current = statusIndex(status);

  return (
    <div className="w-full">
      <ol className="flex items-stretch gap-2 overflow-x-auto pb-2">
        {STATUS_ORDER.map((s, idx) => {
          const isDone = idx < current;
          const isCurrent = idx === current;
          const tone = isCurrent
            ? 'bg-primary/10 border-primary text-primary'
            : isDone
            ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
            : 'bg-neutral-100 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-500';

          return (
            <li
              key={s}
              className={`relative flex min-w-[140px] flex-1 flex-col items-start gap-0.5 rounded-xl border px-3 py-2 transition ${tone}`}
            >
              <span className="text-[10px] font-semibold uppercase tracking-wide opacity-70">
                Step {idx + 1}
              </span>
              <span className="text-sm font-medium leading-tight">
                {STATUS_LABEL[s]}
              </span>
              {isCurrent && (
                <span className="absolute -bottom-[2px] left-3 right-3 h-[2px] rounded-full bg-current opacity-80" />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
