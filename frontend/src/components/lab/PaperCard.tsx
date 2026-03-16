'use client';

import { PaperStatusType } from './paper/PaperDetailPanel';

type PaperCardProps = {
  title: string;
  status: PaperStatusType;
  collaborators: string[];
  lastEdited: string;
  theme: any;
  darkMode: boolean;
  onClick?: () => void;
};

export function PaperCard({
  title,
  status,
  collaborators,
  lastEdited,
  theme,
  darkMode,
  onClick,
}: PaperCardProps) {
  // Map statuses to minimal badges (60-30-10 rule)
  // Backgrounds remain neutral surface/bg, text is muted
  // Only the 'dot' or subtle border is accented.
  const getStatusStyles = () => {
    switch (status) {
      case 'published':
        return {
          dot: theme.primary, // The 10%
          label: 'Published',
        };
      case 'review_done':
        return {
          dot: theme.secondary,
          label: 'Review Done',
        };
      case 'in_progress':
        return {
          dot: theme.tertiary, // Tertiary accent
          label: 'In Progress',
        };
      case 'waiting_review':
        return {
          dot: '#d97706', // amber-600
          label: 'Waiting Review',
        };
      case 'draft':
      default:
        return {
          dot: theme.muted, // Neutral
          label: 'Draft',
        };
    }
  };

  const statusStyle = getStatusStyles();

  return (
    <div
      onClick={onClick}
      className="glass-card rounded-2xl p-6 transition-all duration-300 cursor-pointer group flex flex-col h-full relative overflow-hidden shadow-sm hover:shadow-md"
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'translateY(-2px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)';
      }}
    >
      <div className="flex justify-between items-start mb-4">
        {/* Minimal 60-30-10 Status Badge */}
        <div
          className="flex items-center gap-2 text-xs px-3 py-1 rounded-full font-medium border"
          style={{
            backgroundColor: theme.bg,
            borderColor: theme.border,
            color: theme.text,
          }}
        >
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: statusStyle.dot }}
          ></span>
          {statusStyle.label}
        </div>
      </div>

      <h3
        className="text-lg font-medium leading-snug transition-colors mb-6 flex-1"
        style={{ color: theme.text }}
      >
        {title}
      </h3>

      <div
        className="mt-auto flex justify-between items-center text-sm pt-4"
        style={{ borderTop: `1px solid ${theme.border}` }}
      >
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
        <span style={{ color: theme.muted, fontSize: '0.8rem' }}>{lastEdited}</span>
      </div>
    </div>
  );
}
