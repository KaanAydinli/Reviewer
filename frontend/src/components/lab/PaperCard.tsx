'use client';

type PaperCardProps = {
  title: string;
  status: 'draft' | 'waiting' | 'reviewing' | 'review_done' | 'published';
  collaborators: string[];
  lastEdited: string;
  onClick: () => void;
  theme: any;
  darkMode: boolean;
  collaboratorsLabel?: string;
};

export function PaperCard({
  title,
  status,
  collaborators,
  lastEdited,
  theme,
  darkMode,
  onClick,
  collaboratorsLabel,
}: PaperCardProps) {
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
    </div>
  );
}
