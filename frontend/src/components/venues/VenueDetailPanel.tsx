'use client';

import { useEffect, useState } from 'react';
import { X, FileText, BookOpen, Cpu, Shield, Copy, ChevronDown, ChevronUp } from 'lucide-react';
import { getVenue, copyVenue, type VenueDetailOut, type FormatSpecOut, type ReferenceSpecOut } from '@/lib/api';

type Props = {
  venueId: number | null;
  onClose: () => void;
  onCreated: (v: VenueDetailOut) => void;
  theme: any;
};

function FieldRow({ label, value }: { label: string; value: React.ReactNode }) {
  const empty = value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
  return (
    <div className="flex justify-between items-start gap-4 py-2 border-b" style={{ borderColor: 'var(--row-border)' }}>
      <span className="text-xs font-medium shrink-0 w-48" style={{ color: 'var(--muted)' }}>{label}</span>
      <span className="text-xs text-right" style={{ color: empty ? 'var(--muted)' : 'var(--text)', opacity: empty ? 0.4 : 1 }}>
        {empty ? '— not set' : Array.isArray(value) ? value.join(', ') : String(value)}
      </span>
    </div>
  );
}

function BoolRow({ label, value }: { label: string; value: boolean }) {
  return (
    <div className="flex justify-between items-start gap-4 py-2 border-b" style={{ borderColor: 'var(--row-border)' }}>
      <span className="text-xs font-medium shrink-0 w-48" style={{ color: 'var(--muted)' }}>{label}</span>
      <span className="text-xs font-semibold" style={{ color: value ? '#22c55e' : '#ef4444' }}>
        {value ? 'Yes' : 'No'}
      </span>
    </div>
  );
}

function SectionHeader({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-2 mt-6 mb-2">
      {icon}
      <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>{title}</h4>
    </div>
  );
}

function FormatSpecView({ spec, theme }: { spec: FormatSpecOut; theme: any }) {
  return (
    <>
      <SectionHeader icon={<FileText size={12} style={{ color: theme.primary }} />} title="Document & Class" />
      <FieldRow label="Document class" value={spec.required_document_class} />
      <FieldRow label="Class options (required)" value={spec.required_class_options} />
      <FieldRow label="Class options (forbidden)" value={spec.forbidden_class_options} />
      <FieldRow label="Class options (allowed)" value={spec.allowed_class_options} />
      <FieldRow label="Required packages" value={spec.required_packages} />
      <FieldRow label="Forbidden packages" value={spec.forbidden_packages} />

      <SectionHeader icon={<FileText size={12} style={{ color: theme.primary }} />} title="Layout" />
      <FieldRow label="Font size (pt)" value={spec.required_font_size_pt} />
      <FieldRow label="Column count" value={spec.required_column_count} />
      <FieldRow label="Paper size" value={spec.required_paper_size} />

      <SectionHeader icon={<FileText size={12} style={{ color: theme.primary }} />} title="Content Limits" />
      <FieldRow label="Min pages" value={spec.min_pages || null} />
      <FieldRow label="Max pages" value={spec.max_pages} />
      <FieldRow label="Min words" value={spec.min_words || null} />
      <FieldRow label="Max words" value={spec.max_words} />
      <FieldRow label="Word count target" value={spec.word_count_target} />
      <BoolRow label="Count references" value={spec.include_references_in_word_count} />
      <BoolRow label="Count appendices" value={spec.include_appendices_in_word_count} />
      <BoolRow label="Count footnotes" value={spec.include_footnotes_in_word_count} />

      <SectionHeader icon={<FileText size={12} style={{ color: theme.primary }} />} title="Authorship & Sections" />
      <BoolRow label="Title required" value={spec.title_required} />
      <FieldRow label="Min authors" value={spec.min_authors > 1 ? spec.min_authors : null} />
      <FieldRow label="Required sections" value={spec.required_sections} />
      <FieldRow label="Section order" value={spec.section_order} />

      <SectionHeader icon={<Shield size={12} style={{ color: theme.primary }} />} title="Override Permissions" />
      <BoolRow label="Allow geometry override" value={spec.allow_geometry_override} />
      <BoolRow label="Allow margin setlength" value={spec.allow_margin_setlength} />
      <BoolRow label="Allow line spacing override" value={spec.allow_line_spacing_override} />
      <BoolRow label="Allow negative vspace" value={spec.allow_negative_vspace} />
      <BoolRow label="Allow fontsize override" value={spec.allow_fontsize_override} />

      {((spec.llm_inferred && spec.llm_inferred.length > 0) || (spec.llm_notes && spec.llm_notes.length > 0)) && (
        <>
          <SectionHeader icon={<Cpu size={12} style={{ color: theme.muted }} />} title="LLM Notes" />
          {spec.llm_inferred && spec.llm_inferred.length > 0 && (
            <div className="mb-2 p-3 rounded-xl" style={{ backgroundColor: theme.innerBg }}>
              <p className="text-[10px] font-bold uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>Inferred fields</p>
              <p className="text-xs" style={{ color: theme.muted }}>{spec.llm_inferred.join(', ')}</p>
            </div>
          )}
          {spec.llm_notes && spec.llm_notes.map((note, i) => (
            <p key={i} className="text-xs py-1" style={{ color: theme.muted }}>• {note}</p>
          ))}
        </>
      )}
    </>
  );
}

function ReferenceSpecView({ spec, theme }: { spec: ReferenceSpecOut; theme: any }) {
  return (
    <>
      <SectionHeader icon={<BookOpen size={12} style={{ color: theme.primary }} />} title="Reference Rules" />
      <FieldRow label="Citation ordering" value={spec.citation_ordering} />
      <BoolRow label="Verify via CrossRef" value={spec.verify_via_crossref} />
      <FieldRow label="Description" value={spec.description} />

      {spec.accepted_styles.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-medium mb-2" style={{ color: theme.muted }}>Accepted citation styles</p>
          <div className="flex flex-wrap gap-2">
            {spec.accepted_styles.map((s) => (
              <span key={s.id} className="text-[10px] font-semibold px-2.5 py-1 rounded-full"
                style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}>
                {s.name}
              </span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

const toSlug = (v: string) => v.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

export function VenueDetailPanel({ venueId, onClose, onCreated, theme }: Props) {
  const [venue, setVenue] = useState<VenueDetailOut | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [showCopy, setShowCopy] = useState(false);
  const [copyName, setCopyName] = useState('');
  const [copySlug, setCopySlug] = useState('');
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState('');

  useEffect(() => {
    if (!venueId) { setVenue(null); setShowCopy(false); setCopyName(''); setCopySlug(''); setCopyError(''); return; }
    setLoading(true);
    setError('');
    getVenue(venueId)
      .then(setVenue)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load venue'))
      .finally(() => setLoading(false));
  }, [venueId]);

  const handleCopy = async () => {
    if (!venue || !copyName.trim()) { setCopyError('Name is required.'); return; }
    const slug = copySlug.trim() || toSlug(copyName.trim());
    setCopying(true); setCopyError('');
    try {
      const result = await copyVenue(venue.id, { name: copyName.trim(), slug });
      onCreated(result);
    } catch (err) {
      setCopyError(err instanceof Error ? err.message : 'Copy failed');
    } finally {
      setCopying(false);
    }
  };

  const isOpen = Boolean(venueId);

  return (
    <>
      {isOpen && <div className="fixed inset-0 z-20 bg-black/20 backdrop-blur-sm" onClick={onClose} />}

      <div
        className="fixed top-0 right-0 h-full z-30 flex flex-col transition-transform duration-300 ease-in-out shadow-2xl"
        style={{
          width: '480px',
          transform: isOpen ? 'translateX(0)' : 'translateX(100%)',
          backgroundColor: theme.surface,
          borderLeft: `1px solid ${theme.border}`,
          '--text': theme.text,
          '--muted': theme.muted,
          '--row-border': theme.border,
        } as React.CSSProperties}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 shrink-0" style={{ borderBottom: `1px solid ${theme.border}` }}>
          <div>
            <h3 className="text-base font-semibold" style={{ color: theme.text }}>{venue?.name ?? 'Venue Details'}</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl transition-colors hover:bg-black/5 dark:hover:bg-white/5" style={{ color: theme.muted }}>
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {loading && (
            <div className="flex items-center justify-center py-16" style={{ color: theme.muted }}>
              <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin mr-3" />
              <span className="text-sm">Loading…</span>
            </div>
          )}

          {error && <p className="text-sm text-red-500 py-8 text-center">{error}</p>}

          {venue && !loading && (
            <>
              {venue.description && (
                <p className="text-sm mb-4 leading-relaxed" style={{ color: theme.muted }}>{venue.description}</p>
              )}

              {venue.format_spec
                ? <FormatSpecView spec={venue.format_spec} theme={theme} />
                : <div className="mt-4 p-4 rounded-xl text-sm text-center" style={{ backgroundColor: theme.innerBg, color: theme.muted }}>No format spec attached</div>
              }

              {venue.reference_spec
                ? <ReferenceSpecView spec={venue.reference_spec} theme={theme} />
                : <div className="mt-4 p-4 rounded-xl text-sm text-center" style={{ backgroundColor: theme.innerBg, color: theme.muted }}>No reference spec attached</div>
              }

              {/* Duplicate section */}
              <div className="mt-6 pt-4" style={{ borderTop: `1px solid ${theme.border}` }}>
                <button
                  onClick={() => { setShowCopy(v => !v); setCopyName(venue.name + ' (copy)'); setCopySlug(''); setCopyError(''); }}
                  className="flex items-center gap-2 text-xs font-semibold transition-colors hover:opacity-80"
                  style={{ color: theme.muted }}
                >
                  <Copy size={13} />
                  Duplicate venue
                  {showCopy ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>

                {showCopy && (
                  <div className="mt-3 space-y-2">
                    <div>
                      <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>Name</label>
                      <input
                        value={copyName}
                        onChange={(e) => setCopyName(e.target.value)}
                        className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
                        style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text }}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>Slug (auto from name if blank)</label>
                      <input
                        value={copySlug}
                        onChange={(e) => setCopySlug(e.target.value)}
                        placeholder={toSlug(copyName)}
                        className="w-full rounded-xl border px-3 py-2 text-sm font-mono focus:outline-none"
                        style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text }}
                      />
                    </div>
                    {copyError && <p className="text-xs text-red-500">{copyError}</p>}
                    <button
                      onClick={handleCopy}
                      disabled={copying || !copyName.trim()}
                      className="w-full rounded-xl px-4 py-2 text-sm font-semibold transition-all hover:opacity-90 disabled:opacity-40"
                      style={{ backgroundColor: theme.primary, color: 'white' }}
                    >
                      {copying ? 'Duplicating…' : 'Create duplicate'}
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
