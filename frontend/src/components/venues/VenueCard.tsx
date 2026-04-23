'use client';

import type { VenueOut } from '@/lib/api';

type Props = {
  venue: VenueOut;
  onClick: () => void;
  theme: any;
};

export function VenueCard({ venue, onClick, theme }: Props) {
  const hasFormat = Boolean(venue.format_spec_id);
  const hasReference = Boolean(venue.reference_spec_id);

  return (
    <div
      onClick={onClick}
      className="glass-card rounded-2xl p-6 transition-all duration-300 flex flex-col h-full relative overflow-hidden shadow-sm cursor-pointer group hover:shadow-md"
      onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-2px)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; }}
    >
      <div className="flex justify-between items-start mb-4">
        <div className="flex gap-2">
          {hasFormat && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
              Format
            </span>
          )}
          {hasReference && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
              References
            </span>
          )}
          {!hasFormat && !hasReference && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">
              No specs
            </span>
          )}
        </div>
        {venue.is_system && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
            System
          </span>
        )}
      </div>

      <h3
        className="text-lg font-medium leading-snug mb-1 flex-1"
        style={{ color: theme.text }}
      >
        {venue.name}
      </h3>

      <p className="text-xs font-mono mb-4" style={{ color: theme.muted }}>
        {venue.slug}
      </p>

      {venue.description && (
        <p className="text-sm leading-relaxed mb-4 line-clamp-2" style={{ color: theme.muted }}>
          {venue.description}
        </p>
      )}

      <div
        className="mt-auto pt-4 flex justify-between items-center text-xs"
        style={{ borderTop: `1px solid ${theme.border}`, color: theme.muted }}
      >
        <span>{new Date(venue.created_at).toLocaleDateString()}</span>
        <span
          className="opacity-0 group-hover:opacity-100 transition-opacity font-medium"
          style={{ color: theme.primary }}
        >
          View details →
        </span>
      </div>
    </div>
  );
}
