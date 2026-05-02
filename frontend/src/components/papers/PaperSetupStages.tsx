'use client';

import { Check, Circle, Loader2 } from 'lucide-react';
import type { Paper } from '@/lib/papers';

type StageStatus = 'done' | 'error' | 'running' | 'pending';

type Stage = {
  id: string;
  label: string;
  status: StageStatus;
};

function deriveStages(paper: Paper): Stage[] {
  const checksRun = paper.meta.citation_checked || paper.meta.format_checked;
  const aiRunning =
    !!paper.meta.ai_review_started_at &&
    !paper.meta.ai_review_done_at &&
    !paper.meta.ai_review_error;
  const aiDone = !!paper.meta.ai_review_done_at;
  const aiFailed = !!paper.meta.ai_review_error;

  return [
    { id: 'invite', label: 'Invite accepted', status: 'done' },
    { id: 'clone',  label: 'Project cloned',  status: 'done' },
    { id: 'checks', label: 'Checks run',       status: checksRun ? 'done' : 'pending' },
    {
      id: 'ai',
      label: 'AI reviewed',
      status: aiFailed ? 'error' : aiRunning ? 'running' : aiDone ? 'done' : 'pending',
    },
  ];
}

type StageStyle = { pill: string; num: string; text: string };

const STYLE: Record<StageStatus, StageStyle> = {
  done:    { pill: 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40',  num: 'bg-emerald-500 text-white',    text: 'text-emerald-700 dark:text-emerald-300' },
  error:   { pill: 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40',                 num: 'bg-red-500 text-white',         text: 'text-red-700 dark:text-red-300' },
  running: { pill: 'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40',             num: 'bg-blue-500 text-white',         text: 'text-blue-700 dark:text-blue-300' },
  pending: { pill: 'border-neutral-200 dark:border-neutral-800 bg-transparent',                       num: 'bg-neutral-200 dark:bg-neutral-700 text-neutral-500 dark:text-neutral-400', text: 'text-neutral-400 dark:text-neutral-500' },
};

function StatusIcon({ status }: { status: StageStatus }) {
  if (status === 'done') return <Check size={8} strokeWidth={3} className="text-white" />;
  if (status === 'running') return <Loader2 size={10} className="animate-spin" />;
  if (status === 'error') return <span className="text-[9px] font-bold text-white leading-none">!</span>;
  return <Circle size={8} className="opacity-30" />;
}

export function PaperSetupStages({ paper }: { paper: Paper }) {
  const stages = deriveStages(paper);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {stages.map((stage, idx) => {
        const s = STYLE[stage.status];
        return (
          <button
            key={stage.id}
            type="button"
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-opacity hover:opacity-75 ${s.pill} ${s.text}`}
          >
            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${s.num}`}>
              {stage.status === 'running'
                ? <Loader2 size={8} className="animate-spin text-white" />
                : stage.status === 'done'
                ? <Check size={8} strokeWidth={3} className="text-white" />
                : stage.status === 'error'
                ? <span className="text-[9px] font-bold text-white">!</span>
                : <span>{idx + 1}</span>
              }
            </span>
            <span>{stage.label}</span>
          </button>
        );
      })}
    </div>
  );
}
