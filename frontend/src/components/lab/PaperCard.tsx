'use client';

import type { PaperPipelineState, UserNotification } from '@/lib/api';
import { X, Lock } from 'lucide-react';

type PaperCardProps = {
  title: string;
  status: 'draft' | 'waiting' | 'reviewing' | 'review_done' | 'published';
  pipelineCurrentStepId?: string;
  pipeline?: PaperPipelineState;
  collaborators: string[];
  lastEdited: string;
  onClick: () => void;
  theme: any;
  darkMode: boolean;
  pendingRequests?: number;
  collaboratorsLabel?: string;
  attendeeNotifications?: UserNotification[];
  onDismissNotification?: (id: string) => void;
  suspended?: boolean;
};

export function PaperCard({
  title,
  status,
  pipelineCurrentStepId,
  pipeline,
  collaborators,
  lastEdited,
  theme,
  darkMode,
  onClick,
  pendingRequests = 0,
  collaboratorsLabel,
  attendeeNotifications = [],
  onDismissNotification,
  suspended = false,
}: PaperCardProps) {
  const displayStepLabel = (stepId?: string) => {
    if (!stepId) return 'Unknown';
    if (stepId === 'reference_format_check' || stepId === 'ai_review' || stepId === 'reviewing') {
      return 'In Review';
    }
    return stepId.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  };

  // Map statuses to minimal badges (60-30-10 rule)
  // Backgrounds remain neutral surface/bg, text is muted
  // Only the 'dot' or subtle border is accented.
  const statusColors = {
    draft: 'bg-gray-200 text-gray-700',
    waiting: 'bg-yellow-200 text-yellow-700',
    reviewing: 'bg-blue-200 text-blue-700',
    review_done: 'bg-green-200 text-green-700',
    published: 'bg-purple-200 text-purple-700',
  };

  const statusLabels = {
    draft: 'Draft',
    waiting: 'Waiting',
    reviewing: 'In Review',
    review_done: 'Review Done',
    published: 'Published',
  };

  const computedStatus: 'draft' | 'waiting' | 'reviewing' | 'review_done' | 'published' = (() => {
    if (pipelineCurrentStepId === 'reference_format_check' || pipelineCurrentStepId === 'ai_review' || pipelineCurrentStepId === 'reviewing') {
      return 'reviewing';
    }
    if (pipelineCurrentStepId === 'review_done') {
      return 'review_done';
    }
    return status;
  })();

  return (
    <div
      onClick={suspended ? undefined : onClick}
      className={`glass-card rounded-2xl p-6 transition-all duration-300 flex flex-col h-full relative overflow-hidden shadow-sm ${
        suspended ? 'cursor-not-allowed opacity-60' : 'cursor-pointer group hover:shadow-md'
      }`}
      onMouseEnter={(e) => {
        if (!suspended) e.currentTarget.style.transform = 'translateY(-2px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)';
      }}
    >
      {suspended && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/5 dark:bg-black/20 rounded-2xl backdrop-blur-[1px]">
          <div className="flex items-center gap-1.5 bg-amber-100 dark:bg-amber-900/60 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 px-3 py-1.5 rounded-xl text-xs font-semibold shadow">
            <Lock size={11} />
            Suspended — Draft
          </div>
        </div>
      )}
      <div className="flex justify-between items-start mb-4">
        {/* Minimal 60-30-10 Status Badge */}
        <div
          className="flex items-center gap-2 text-xs rounded-full font-medium"
          style={{
            borderColor: theme.border,
            color: theme.text,
          }}
        >
          <span
            className={`capitalize text-[10px] font-bold px-2 py-0.5 rounded-full ${statusColors[computedStatus]}`}
          >
            {statusLabels[computedStatus]}
          </span>
          {pendingRequests > 0 && (
            <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center shadow-sm">
              <span className="w-1.5 h-1.5 bg-white rounded-full mr-1 animate-pulse" />
              {pendingRequests} Pending
            </span>
          )}
        </div>
      </div>

      <h3
        className="text-lg font-medium leading-snug transition-colors mb-6 flex-1"
        style={{ color: theme.text }}
      >
        {title}
      </h3>

      <div
        className="mt-auto flex justify-between items-end text-sm pt-4"
        style={{ borderTop: `1px solid ${theme.border}` }}
      >
        <div className="flex flex-col gap-1.5 items-start">
          {collaboratorsLabel && (
            <span style={{ fontSize: '0.65rem', color: theme.muted, textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: 600 }}>
              {collaboratorsLabel}
            </span>
          )}
          <div className="flex -space-x-2">
          {collaborators.slice(0, 3).map((name, i) => (
            <div
              key={i}
              className="w-8 h-8 rounded-full border-2 flex items-center justify-center text-xs font-medium"
              style={{
                backgroundColor: theme.bg,
                borderColor: theme.surface,
                color: theme.text,
              }}
            >
              {name[0]}
            </div>
          ))}
          {collaborators.length > 3 && (
            <div
              className="w-8 h-8 rounded-full border-2 flex items-center justify-center text-xs"
              style={{
                backgroundColor: theme.border,
                borderColor: theme.surface,
                color: theme.muted,
              }}
            >
              +{collaborators.length - 3}
            </div>
          )}
        </div>
        </div>
        <span style={{ color: theme.muted, fontSize: '0.8rem' }}>{lastEdited}</span>
      </div>

      {attendeeNotifications && attendeeNotifications.length > 0 && (
        <div className="mt-4 flex flex-col gap-2 items-start relative z-20">
          {attendeeNotifications.map((notif) => (
            <div
              key={notif.id}
              className="w-full bg-blue-50/80 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-700/50 rounded-xl p-3 text-xs shadow-sm"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-start mb-1.5">
                <span className="font-semibold text-blue-700 dark:text-blue-300">Host Update</span>
                <button
                  onClick={() => onDismissNotification?.(notif.id)}
                  className="text-blue-400 dark:text-blue-500 hover:text-blue-600 dark:hover:text-blue-300 transition-colors p-0.5 rounded"
                  title="Dismiss notification"
                >
                  <X size={12} />
                </button>
              </div>
              <p className="text-blue-800 dark:text-blue-200 opacity-90 leading-relaxed italic">{notif.message}</p>
            </div>
          ))}
        </div>
      )}

      {pipeline?.branches?.length ? (
        <div className="absolute left-4 right-4 bottom-3 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-30">
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white/95 dark:bg-neutral-900/95 backdrop-blur px-3 py-2 shadow-lg">
            <p className="text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
              Branch Stages
            </p>
            <div className="space-y-1 max-h-28 overflow-auto pr-1">
              {pipeline.branches.map((branch) => (
                <div key={branch.id} className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-medium text-neutral-700 dark:text-neutral-300 truncate">
                    {branch.name}
                  </span>
                  <span className="text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                    {displayStepLabel(branch.current_step_id)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
