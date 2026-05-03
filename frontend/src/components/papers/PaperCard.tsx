'use client';

import { STATUS_LABEL, STATUS_TONE, type Paper } from '@/lib/papers';

type Props = {
  paper: Paper;
  onOpen: () => void;
  myDeadline?: string | null;
};

const TONE_BG: Record<string, string> = {
  amber: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
  blue: 'bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30',
  violet: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30',
  cyan: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30',
  indigo: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/30',
  fuchsia: 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300 border-fuchsia-500/30',
  emerald: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
};

export function PaperCard({ paper, onOpen, myDeadline }: Props) {
  const tone = TONE_BG[STATUS_TONE[paper.status]] ?? TONE_BG.amber;
  const reviewerCount = paper.reviewers.filter((r) => r.status !== 'DECLINED').length;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative flex flex-col rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 text-left shadow-sm transition hover:-translate-y-[2px] hover:border-primary/40 hover:shadow-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${tone}`}>
          {STATUS_LABEL[paper.status]}
        </span>
        <span className="rounded-md bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
          Round {paper.round}
        </span>
      </div>

      <h3 className="mt-3 line-clamp-2 text-base font-semibold text-neutral-900 dark:text-neutral-100">
        {paper.title || 'Untitled — pending scrape'}
      </h3>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
        <span>{paper.authors.length} author{paper.authors.length === 1 ? '' : 's'}</span>
        <span>{reviewerCount} reviewer{reviewerCount === 1 ? '' : 's'}</span>
        {(myDeadline ?? paper.meta.global_deadline) && (
          <span>Due {myDeadline ?? paper.meta.global_deadline}</span>
        )}
      </div>

      {paper.pending_request_count > 0 && (
        <span className="mt-3 inline-flex w-fit items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
          {paper.pending_request_count} pending request{paper.pending_request_count === 1 ? '' : 's'}
        </span>
      )}

      <div className="absolute inset-x-0 bottom-0 h-[2px] origin-left scale-x-0 bg-gradient-to-r from-primary/0 via-primary/60 to-primary/0 transition-transform duration-500 group-hover:scale-x-100" />
    </button>
  );
}
