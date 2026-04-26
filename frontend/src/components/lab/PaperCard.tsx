'use client';

import type { UserNotification } from '@/lib/api';
import { X, Lock } from 'lucide-react';

import { PaperStatusType } from './paper/PaperDetailPanel';

type PaperCardProps = {
  title: string;
  status: PaperStatusType;
  round?: number;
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
  round,
  collaborators,
  lastEdited,
  theme,
  darkMode: _darkMode,
  onClick,
  pendingRequests = 0,
  collaboratorsLabel,
  attendeeNotifications = [],
  onDismissNotification,
  suspended = false,
}: PaperCardProps) {
  const statusColors: Record<PaperStatusType, string> = {
    draft: 'bg-gray-200 text-gray-700',
    reviewer_assignment: 'bg-indigo-200 text-indigo-700',
    venue_decision: 'bg-purple-200 text-purple-700',
    in_review: 'bg-blue-200 text-blue-700',
    review_done: 'bg-green-200 text-green-700',
    accepted: 'bg-emerald-200 text-emerald-700',
    rejected: 'bg-red-200 text-red-700',
    change_required: 'bg-orange-200 text-orange-700',
  };

  const statusLabels: Record<PaperStatusType, string> = {
    draft: 'Draft',
    reviewer_assignment: 'Assigning',
    venue_decision: 'Venue',
    in_review: 'In Review',
    review_done: 'Review Done',
    accepted: 'Accepted',
    rejected: 'Rejected',
    change_required: 'Change Req.',
  };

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
            className={`capitalize text-[10px] font-bold px-2 py-0.5 rounded-full ${statusColors[status]}`}
          >
            {statusLabels[status]}
          </span>
          {typeof round === 'number' && round >= 1 && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400">
              Round {round}
            </span>
          )}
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

    </div>
  );
}
