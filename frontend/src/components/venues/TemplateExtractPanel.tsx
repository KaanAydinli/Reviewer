'use client';

import { useState } from 'react';
import { X, FileText, Cpu, AlertCircle, Shield } from 'lucide-react';
import { createVenueFromTemplate } from '@/lib/api';
import type { TemplateExtractOut, VenueDetailOut, VenueSpecIn, VenueRefSpecIn } from '@/lib/api';

type Props = {
  extract: TemplateExtractOut | null;
  onClose: () => void;
  onVenueCreated: (v: VenueDetailOut) => void;
  theme: any;
};

const toSlug = (v: string) => v.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

function FieldRow({ label, value }: { label: string; value: React.ReactNode }) {
  const empty = value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
  return (
    <div className="flex justify-between items-start gap-4 py-2 border-b" style={{ borderColor: 'var(--row-border)' }}>
      <span className="text-xs font-medium shrink-0 w-44" style={{ color: 'var(--muted)' }}>{label}</span>
      <span className="text-xs text-right" style={{ color: empty ? 'var(--muted)' : 'var(--text)', opacity: empty ? 0.35 : 1 }}>
        {empty ? '— not set' : Array.isArray(value) ? value.join(', ') : String(value)}
      </span>
    </div>
  );
}

function BoolRow({ label, value }: { label: string; value: boolean }) {
  return (
    <div className="flex justify-between items-start gap-4 py-2 border-b" style={{ borderColor: 'var(--row-border)' }}>
      <span className="text-xs font-medium shrink-0 w-44" style={{ color: 'var(--muted)' }}>{label}</span>
      <span className="text-xs font-semibold" style={{ color: value ? '#22c55e' : '#ef4444' }}>{value ? 'Yes' : 'No'}</span>
    </div>
  );
}

function GroupTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-2 mt-5 mb-1">
      {icon}
      <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>{title}</span>
    </div>
  );
}

export function TemplateExtractPanel({ extract, onClose, onVenueCreated, theme }: Props) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [citationOrdering, setCitationOrdering] = useState('NONE');
  const [verifyCrossref, setVerifyCrossref] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isOpen = Boolean(extract);
  const spec = extract?.format_spec_draft;

  const handleNameChange = (v: string) => {
    setName(v);
    if (!slug || slug === toSlug(name)) setSlug(toSlug(v));
  };

  const handleCreate = async () => {
    if (!extract) return;
    if (!name.trim() || !slug.trim()) { setError('Name and slug are required.'); return; }
    setLoading(true);
    setError('');
    try {
      const result = await createVenueFromTemplate({
        template_id: extract.id,
        name: name.trim(),
        slug: slug.trim(),
        description: description.trim() || undefined,
        format_spec: spec as VenueSpecIn,
        reference_spec: {
          citation_ordering: citationOrdering,
          verify_via_crossref: verifyCrossref,
        } as VenueRefSpecIn,
      });
      onVenueCreated(result);
      setName(''); setSlug(''); setDescription('');
      setCitationOrdering('NONE'); setVerifyCrossref(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create venue');
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = { borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text };

  return (
    <>
      {isOpen && <div className="fixed inset-0 z-20 bg-black/20 backdrop-blur-sm" onClick={onClose} />}

      <div
        className="fixed top-0 right-0 h-full z-30 flex flex-col transition-transform duration-300 ease-in-out shadow-2xl"
        style={{
          width: '520px',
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
            <div>
              <h3 className="text-base font-semibold" style={{ color: theme.text }}>Extracted Spec</h3>
              {extract && <p className="text-xs mt-0.5" style={{ color: theme.muted }}>{extract.name}</p>}
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl transition-colors hover:bg-black/5 dark:hover:bg-white/5" style={{ color: theme.muted }}>
            <X size={16} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {extract && spec && (
            <>
              {/* Confidence / unresolvable warnings */}
              {extract.detected_bib_style && (
                <div className="mb-4 p-3 rounded-xl flex items-center gap-2" style={{ backgroundColor: theme.chipBgHost }}>
                  <Cpu size={12} style={{ color: theme.primary }} />
                  <p className="text-xs" style={{ color: theme.primary }}>
                    Detected bib style: <strong>{extract.detected_bib_style}</strong>
                    {extract.detected_bib_style_confidence !== undefined && (
                      <span className="ml-1 opacity-60">({Math.round(extract.detected_bib_style_confidence * 100)}% confidence)</span>
                    )}
                  </p>
                </div>
              )}

              {extract.unresolvable.length > 0 && (
                <div className="mb-4 p-3 rounded-xl" style={{ backgroundColor: '#fef3c7' }}>
                  <div className="flex items-center gap-1.5 mb-1">
                    <AlertCircle size={11} className="text-amber-600" />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Could not resolve</span>
                  </div>
                  <p className="text-xs text-amber-700">{extract.unresolvable.join(', ')}</p>
                </div>
              )}

              {/* Format spec preview */}
              <GroupTitle icon={<FileText size={11} style={{ color: theme.primary }} />} title="Document & Class" />
              <FieldRow label="Document class" value={spec.required_document_class} />
              <FieldRow label="Class options (required)" value={spec.required_class_options} />
              <FieldRow label="Class options (forbidden)" value={spec.forbidden_class_options} />
              <FieldRow label="Required packages" value={spec.required_packages} />
              <FieldRow label="Forbidden packages" value={spec.forbidden_packages} />

              <GroupTitle icon={<FileText size={11} style={{ color: theme.primary }} />} title="Layout" />
              <FieldRow label="Font size (pt)" value={spec.required_font_size_pt} />
              <FieldRow label="Column count" value={spec.required_column_count} />
              <FieldRow label="Paper size" value={spec.required_paper_size} />

              <GroupTitle icon={<FileText size={11} style={{ color: theme.primary }} />} title="Content Limits" />
              <FieldRow label="Min pages" value={(spec.min_pages ?? 0) > 0 ? spec.min_pages : null} />
              <FieldRow label="Max pages" value={spec.max_pages} />
              <FieldRow label="Min words" value={(spec.min_words ?? 0) > 0 ? spec.min_words : null} />
              <FieldRow label="Max words" value={spec.max_words} />
              <FieldRow label="Word count target" value={spec.word_count_target} />
              <BoolRow label="Count references" value={spec.include_references_in_word_count ?? false} />
              <BoolRow label="Count appendices" value={spec.include_appendices_in_word_count ?? false} />
              <BoolRow label="Count footnotes" value={spec.include_footnotes_in_word_count ?? true} />

              <GroupTitle icon={<FileText size={11} style={{ color: theme.primary }} />} title="Sections" />
              <FieldRow label="Required sections" value={spec.required_sections} />
              <FieldRow label="Section order" value={spec.section_order} />

              <GroupTitle icon={<Shield size={11} style={{ color: theme.primary }} />} title="Override Permissions" />
              <BoolRow label="Allow geometry override" value={spec.allow_geometry_override ?? true} />
              <BoolRow label="Allow margin setlength" value={spec.allow_margin_setlength ?? true} />
              <BoolRow label="Allow line spacing override" value={spec.allow_line_spacing_override ?? true} />
              <BoolRow label="Allow negative vspace" value={spec.allow_negative_vspace ?? true} />
              <BoolRow label="Allow fontsize override" value={spec.allow_fontsize_override ?? true} />

              {spec.llm_inferred && spec.llm_inferred.length > 0 && (
                <>
                  <GroupTitle icon={<Cpu size={11} style={{ color: theme.muted }} />} title="LLM Inferred" />
                  <p className="text-xs mb-2" style={{ color: theme.muted }}>{spec.llm_inferred.join(', ')}</p>
                </>
              )}

              {/* Divider */}
              <div className="mt-6 mb-2 pt-4" style={{ borderTop: `1px solid ${theme.border}` }}>
                <p className="text-xs font-bold uppercase tracking-wider mb-4" style={{ color: theme.muted }}>Create Venue from this Template</p>
              </div>

              {/* Venue name + slug */}
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div>
                  <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>Name</label>
                  <input value={name} onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="ICML 2025" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inputStyle} />
                </div>
                <div>
                  <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>Slug</label>
                  <input value={slug} onChange={(e) => setSlug(toSlug(e.target.value))}
                    placeholder="icml-2025" className="w-full rounded-xl border px-3 py-2 text-sm font-mono focus:outline-none" style={inputStyle} />
                </div>
              </div>

              <div className="mb-3">
                <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>Description (optional)</label>
                <input value={description} onChange={(e) => setDescription(e.target.value)}
                  placeholder="International Conference on Machine Learning" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inputStyle} />
              </div>

              {/* Reference spec */}
              <div className="grid grid-cols-2 gap-3 items-end mb-3">
                <div>
                  <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>Citation ordering</label>
                  <select value={citationOrdering} onChange={(e) => setCitationOrdering(e.target.value)}
                    className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inputStyle}>
                    <option value="NONE">None</option>
                    <option value="NUMBERED">Numbered</option>
                    <option value="AUTHOR_YEAR">Author-Year</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 cursor-pointer select-none pb-2">
                  <input type="checkbox" checked={verifyCrossref} onChange={(e) => setVerifyCrossref(e.target.checked)} className="rounded" />
                  <span className="text-sm" style={{ color: theme.muted }}>Verify via CrossRef</span>
                </label>
              </div>

              {error && <p className="text-xs mb-3" style={{ color: theme.danger }}>{error}</p>}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 shrink-0 flex gap-3" style={{ borderTop: `1px solid ${theme.border}` }}>
          <button onClick={onClose} className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5" style={{ color: theme.muted }}>
            Cancel
          </button>
          <button onClick={handleCreate} disabled={loading || !extract}
            className="flex-[2] rounded-xl px-4 py-2.5 text-sm font-bold transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
            style={{ backgroundColor: theme.primary, color: 'white' }}>
            {loading ? 'Creating…' : 'Create Venue'}
          </button>
        </div>
      </div>
    </>
  );
}
