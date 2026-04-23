'use client';

import { useEffect, useState } from 'react';
import { X, FileText, BookOpen, Cpu } from 'lucide-react';
import { getVenue, type VenueDetailOut } from '@/lib/api';

type Props = {
  venueId: number | null;
  onClose: () => void;
  theme: any;
};

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) return null;
  return (
    <div className="flex justify-between items-start gap-4 py-2" style={{ borderBottom: '1px solid var(--row-border)' }}>
      <span className="text-xs font-medium shrink-0 w-48" style={{ color: 'var(--muted)' }}>{label}</span>
      <span className="text-xs text-right" style={{ color: 'var(--text)' }}>
        {Array.isArray(value) ? value.join(', ') : String(value)}
      </span>
    </div>
  );
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <div className="flex items-center gap-2 mb-3">
        {icon}
        <h4 className="text-sm font-semibold" style={{ color: 'var(--text)' }}>{title}</h4>
      </div>
      <div>{children}</div>
    </div>
  );
}

export function VenueDetailPanel({ venueId, onClose, theme }: Props) {
  const [venue, setVenue] = useState<VenueDetailOut | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!venueId) { setVenue(null); return; }
    setLoading(true);
    setError('');
    getVenue(venueId)
      .then(setVenue)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load venue'))
      .finally(() => setLoading(false));
  }, [venueId]);

  const isOpen = Boolean(venueId);

  return (
    <>
      {isOpen && (
        <div className="fixed inset-0 z-20 bg-black/20 backdrop-blur-sm" onClick={onClose} />
      )}

      <div
        className="fixed top-0 right-0 h-full z-30 flex flex-col transition-transform duration-300 ease-in-out shadow-2xl"
        style={{
          width: '420px',
          transform: isOpen ? 'translateX(0)' : 'translateX(100%)',
          backgroundColor: theme.surface,
          borderLeft: `1px solid ${theme.border}`,
          '--text': theme.text,
          '--muted': theme.muted,
          '--row-border': theme.border,
        } as React.CSSProperties}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: `1px solid ${theme.border}` }}>
          <div>
            <h3 className="text-base font-semibold" style={{ color: theme.text }}>
              {venue?.name ?? 'Venue Details'}
            </h3>
            {venue && (
              <p className="text-xs font-mono mt-0.5" style={{ color: theme.muted }}>{venue.slug}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl transition-colors hover:bg-black/5 dark:hover:bg-white/5"
            style={{ color: theme.muted }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {loading && (
            <div className="flex items-center justify-center py-16" style={{ color: theme.muted }}>
              <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin mr-3" />
              <span className="text-sm">Loading...</span>
            </div>
          )}

          {error && (
            <p className="text-sm text-red-500 py-8 text-center">{error}</p>
          )}

          {venue && !loading && (
            <>
              {venue.description && (
                <p className="text-sm mb-6 leading-relaxed" style={{ color: theme.muted }}>
                  {venue.description}
                </p>
              )}

              {/* Format Spec */}
              {venue.format_spec ? (
                <Section icon={<FileText size={14} style={{ color: theme.primary }} />} title="Format Spec">
                  <Row label="Document class" value={venue.format_spec.required_document_class} />
                  <Row label="Required packages" value={venue.format_spec.required_packages} />
                  <Row label="Forbidden packages" value={venue.format_spec.forbidden_packages} />
                  <Row label="Font size (pt)" value={venue.format_spec.required_font_size_pt} />
                  <Row label="Column count" value={venue.format_spec.required_column_count} />
                  <Row label="Paper size" value={venue.format_spec.required_paper_size} />
                  <Row label="Min pages" value={venue.format_spec.min_pages || null} />
                  <Row label="Max pages" value={venue.format_spec.max_pages} />
                  <Row label="Min words" value={venue.format_spec.min_words || null} />
                  <Row label="Max words" value={venue.format_spec.max_words} />
                  <Row label="Word count target" value={venue.format_spec.word_count_target} />
                  <Row label="Required sections" value={venue.format_spec.required_sections} />
                  <Row label="Section order" value={venue.format_spec.section_order} />
                  {venue.format_spec.llm_inferred && venue.format_spec.llm_inferred.length > 0 && (
                    <div className="mt-3 p-3 rounded-xl" style={{ backgroundColor: theme.innerBg }}>
                      <div className="flex items-center gap-1.5 mb-2">
                        <Cpu size={11} style={{ color: theme.muted }} />
                        <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.muted }}>LLM inferred</span>
                      </div>
                      <p className="text-xs" style={{ color: theme.muted }}>
                        {venue.format_spec.llm_inferred.join(', ')}
                      </p>
                    </div>
                  )}
                </Section>
              ) : (
                <div className="mb-6 p-4 rounded-xl text-sm text-center" style={{ backgroundColor: theme.innerBg, color: theme.muted }}>
                  No format spec attached
                </div>
              )}

              {/* Reference Spec */}
              {venue.reference_spec ? (
                <Section icon={<BookOpen size={14} style={{ color: theme.primary }} />} title="Reference Spec">
                  <Row label="Citation ordering" value={venue.reference_spec.citation_ordering} />
                  <Row label="Verify via CrossRef" value={venue.reference_spec.verify_via_crossref ? 'Yes' : 'No'} />
                  <Row label="Description" value={venue.reference_spec.description} />
                  {venue.reference_spec.accepted_styles.length > 0 && (
                    <div className="mt-2">
                      <p className="text-xs font-medium mb-2" style={{ color: theme.muted }}>Accepted styles</p>
                      <div className="flex flex-wrap gap-2">
                        {venue.reference_spec.accepted_styles.map((s) => (
                          <span
                            key={s.id}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}
                          >
                            {s.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </Section>
              ) : (
                <div className="p-4 rounded-xl text-sm text-center" style={{ backgroundColor: theme.innerBg, color: theme.muted }}>
                  No reference spec attached
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
