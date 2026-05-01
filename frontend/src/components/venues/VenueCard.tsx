'use client';

import type { VenueOut } from '@/lib/api';

type Props = {
  venue: VenueOut;
  onClick: () => void;
  theme: any;
};

export function VenueCard({ venue, onClick, theme }: Props) {
  const source = venue.is_system
    ? 'System'
    : venue.template_name
      ? venue.template_name
      : 'Manual';

  return (
    <div
      onClick={onClick}
      className="glass-card rounded-2xl p-6 transition-all duration-300 flex flex-col h-full relative overflow-hidden shadow-sm cursor-pointer group hover:shadow-md"
      onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-2px)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; }}
    >
      {/* Name + badges */}
      <div className="flex justify-between items-start mb-1">
        <h3 className="text-lg font-semibold leading-snug flex-1 pr-3" style={{ color: theme.text }}>
          {venue.name}
        </h3>
        <div className="flex items-center gap-1.5 shrink-0">
          {venue.is_system && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
              System
            </span>
          )}
          <span
            className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
            style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}
            title="Papers using this venue"
          >
            {venue.paper_count} {venue.paper_count === 1 ? 'paper' : 'papers'}
          </span>
        </div>
      </div>

      {/* Source (template name / Manual / System) */}
      <p className="text-xs mb-4 truncate" style={{ color: theme.muted }}>
        {venue.template_name ? `Template: ${source}` : source}
      </p>

      {/* Key spec info */}
      <div className="space-y-2 mb-4">
        {venue.document_class && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md" style={{ backgroundColor: theme.innerBg, color: theme.muted }}>
              class
            </span>
            <span className="text-sm font-mono truncate" style={{ color: theme.text }}>{venue.document_class}</span>
          </div>
        )}
        {venue.detected_bib_style && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md" style={{ backgroundColor: theme.innerBg, color: theme.muted }}>
              bib
            </span>
            <span className="text-sm font-mono truncate" style={{ color: theme.text }}>{venue.detected_bib_style}</span>
          </div>
        )}
      </div>

      {/* Footer */}
      <div
        className="mt-auto pt-3 flex justify-end items-center text-xs"
        style={{ borderTop: `1px solid ${theme.border}` }}
      >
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
