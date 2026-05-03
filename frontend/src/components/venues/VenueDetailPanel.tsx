'use client';

import { useEffect, useState } from 'react';
import { X, FileText, BookOpen, Cpu, Loader2, Shield, Copy, ChevronDown, ChevronUp, Pencil, Check, Trash2 } from 'lucide-react';
import {
  getVenue, copyVenue, updateFormatSpec, updateReferenceSpec, listCitationStyles, deleteVenue,
  generateVenueDescription,
  type VenueDetailOut, type FormatSpecOut, type ReferenceSpecOut, type CitationStyleOut,
} from '@/lib/api';

type Props = {
  venueId: number | null;
  onClose: () => void;
  onCreated: (v: VenueDetailOut) => void;
  onDeleted?: (venueId: number) => void;
  theme: any;
};

// ---------- Read-only helpers ----------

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
      <span
        className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
        style={{
          backgroundColor: value ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)',
          color: value ? '#22c55e' : '#ef4444'
        }}
      >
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
      <FieldRow label="Min abstract words" value={spec.min_abstract_words || null} />
      <FieldRow label="Max abstract words" value={spec.max_abstract_words} />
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
      <div className="mt-3">
        <p className="text-xs font-medium mb-2" style={{ color: theme.muted }}>Accepted bibliography styles</p>
        {spec.accepted_styles.length === 0 ? (
          <p className="text-xs" style={{ color: theme.muted, opacity: 0.4 }}>— not set</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {spec.accepted_styles.map((s) => (
              <div key={s.id} className="flex flex-col px-2.5 py-1.5 rounded-xl border"
                style={{ borderColor: theme.border, backgroundColor: theme.innerBg }}>
                <span className="text-[10px] font-bold" style={{ color: theme.primary }}>{s.name}</span>
                {s.bib_names && s.bib_names.length > 0 && (
                  <span className="text-[10px] font-mono mt-0.5" style={{ color: theme.muted }}>
                    {s.bib_names.join(', ')}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

// ---------- Edit-mode helpers ----------

const toSlug = (v: string) => v.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
const splitTags = (v: string) => v.split(',').map(s => s.trim()).filter(Boolean);

function inp(theme: any) {
  return { borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text };
}

function Label({ children, theme }: { children: React.ReactNode; theme: any }) {
  return <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>{children}</label>;
}

function TagInput({ value, onChange, placeholder, theme }: { value: string; onChange: (v: string) => void; placeholder?: string; theme: any }) {
  return (
    <input value={value} onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder ?? 'comma-separated…'}
      className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
  );
}

function CheckRow({ label, checked, onChange, theme }: { label: string; checked: boolean; onChange: (v: boolean) => void; theme: any }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer select-none py-1">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="rounded" />
      <span className="text-sm" style={{ color: theme.muted }}>{label}</span>
    </label>
  );
}

function EditSectionTitle({ children, open, onToggle, theme }: { children: React.ReactNode; open: boolean; onToggle: () => void; theme: any }) {
  return (
    <button type="button" onClick={onToggle} className="flex items-center gap-2 w-full mt-5 mb-2">
      <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.muted }}>{children}</span>
      {open ? <ChevronUp size={12} style={{ color: theme.muted }} /> : <ChevronDown size={12} style={{ color: theme.muted }} />}
    </button>
  );
}

// ---------- Main component ----------

export function VenueDetailPanel({ venueId, onClose, onCreated, onDeleted, theme }: Props) {
  const [venue, setVenue] = useState<VenueDetailOut | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // delete state
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // duplicate state
  const [showCopy, setShowCopy] = useState(false);
  const [copyName, setCopyName] = useState('');
  const [copySlug, setCopySlug] = useState('');
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState('');

  // description generation
  const [generatingDesc, setGeneratingDesc] = useState(false);
  const [generateDescError, setGenerateDescError] = useState('');

  // edit state
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [showEditFormat, setShowEditFormat] = useState(true);
  const [showEditRef, setShowEditRef] = useState(true);
  const [citationStyles, setCitationStyles] = useState<CitationStyleOut[]>([]);

  // format spec form
  const [docClass, setDocClass] = useState('');
  const [reqClassOptions, setReqClassOptions] = useState('');
  const [forbClassOptions, setForbClassOptions] = useState('');
  const [allowedClassOptions, setAllowedClassOptions] = useState('');
  const [reqPackages, setReqPackages] = useState('');
  const [forbPackages, setForbPackages] = useState('');
  const [fontSize, setFontSize] = useState('');
  const [columnCount, setColumnCount] = useState('');
  const [paperSize, setPaperSize] = useState('');
  const [minPages, setMinPages] = useState('');
  const [maxPages, setMaxPages] = useState('');
  const [minWords, setMinWords] = useState('');
  const [maxWords, setMaxWords] = useState('');
  const [minAbstractWords, setMinAbstractWords] = useState('');
  const [maxAbstractWords, setMaxAbstractWords] = useState('');
  const [wordCountTarget, setWordCountTarget] = useState('BODY');
  const [incRefs, setIncRefs] = useState(false);
  const [incAppendices, setIncAppendices] = useState(false);
  const [incFootnotes, setIncFootnotes] = useState(true);
  const [titleRequired, setTitleRequired] = useState(true);
  const [minAuthors, setMinAuthors] = useState('1');
  const [reqSections, setReqSections] = useState('');
  const [sectionOrder, setSectionOrder] = useState('');
  const [allowGeometry, setAllowGeometry] = useState(true);
  const [allowMargin, setAllowMargin] = useState(true);
  const [allowLineSpacing, setAllowLineSpacing] = useState(true);
  const [allowNegVspace, setAllowNegVspace] = useState(true);
  const [allowFontsize, setAllowFontsize] = useState(true);

  // reference spec form
  const [citationOrdering, setCitationOrdering] = useState('NONE');
  const [verifyCrossref, setVerifyCrossref] = useState(false);
  const [refDescription, setRefDescription] = useState('');
  const [selectedStyleIds, setSelectedStyleIds] = useState<number[]>([]);
  const [typedStyles, setTypedStyles] = useState('');

  useEffect(() => {
    if (!venueId) {
      setVenue(null); setEditing(false); setShowCopy(false);
      setCopyName(''); setCopySlug(''); setCopyError(''); setSaveError('');
      setConfirmDelete(false); setDeleteError('');
      return;
    }
    setConfirmDelete(false); setDeleteError('');
    setLoading(true); setError(''); setEditing(false);
    Promise.all([
      getVenue(venueId),
      listCitationStyles(),
    ]).then(([v, styles]) => {
      setVenue(v);
      setCitationStyles(styles);
      populateFromVenue(v);
    }).catch((err) => setError(err instanceof Error ? err.message : 'Failed to load venue'))
      .finally(() => setLoading(false));
  }, [venueId]);

  const populateFromVenue = (v: VenueDetailOut) => {
    const fs = v.format_spec;
    setDocClass(fs?.required_document_class ?? '');
    setReqClassOptions(fs?.required_class_options?.join(', ') ?? '');
    setForbClassOptions(fs?.forbidden_class_options?.join(', ') ?? '');
    setAllowedClassOptions(fs?.allowed_class_options?.join(', ') ?? '');
    setReqPackages(fs?.required_packages?.join(', ') ?? '');
    setForbPackages(fs?.forbidden_packages?.join(', ') ?? '');
    setFontSize(fs?.required_font_size_pt?.toString() ?? '');
    setColumnCount(fs?.required_column_count?.toString() ?? '');
    setPaperSize(fs?.required_paper_size ?? '');
    setMinPages(fs?.min_pages ? String(fs.min_pages) : '');
    setMaxPages(fs?.max_pages?.toString() ?? '');
    setMinWords(fs?.min_words ? String(fs.min_words) : '');
    setMaxWords(fs?.max_words?.toString() ?? '');
    setMinAbstractWords(fs?.min_abstract_words?.toString() ?? '');
    setMaxAbstractWords(fs?.max_abstract_words?.toString() ?? '');
    setWordCountTarget(fs?.word_count_target ?? 'BODY');
    setIncRefs(fs?.include_references_in_word_count ?? false);
    setIncAppendices(fs?.include_appendices_in_word_count ?? false);
    setIncFootnotes(fs?.include_footnotes_in_word_count ?? true);
    setTitleRequired(fs?.title_required ?? true);
    setMinAuthors(fs?.min_authors?.toString() ?? '1');
    setReqSections(fs?.required_sections?.join(', ') ?? '');
    setSectionOrder(fs?.section_order?.join(', ') ?? '');
    setAllowGeometry(fs?.allow_geometry_override ?? true);
    setAllowMargin(fs?.allow_margin_setlength ?? true);
    setAllowLineSpacing(fs?.allow_line_spacing_override ?? true);
    setAllowNegVspace(fs?.allow_negative_vspace ?? true);
    setAllowFontsize(fs?.allow_fontsize_override ?? true);

    const rs = v.reference_spec;
    setCitationOrdering(rs?.citation_ordering ?? 'NONE');
    setVerifyCrossref(rs?.verify_via_crossref ?? false);
    setRefDescription(rs?.description ?? '');
    setSelectedStyleIds(rs?.accepted_styles?.map(s => s.id) ?? []);
    setTypedStyles(rs?.accepted_bib_styles?.join(', ') ?? '');
  };

  const resolveStyleIds = (): number[] => {
    const ids = new Set(selectedStyleIds);
    const typed = splitTags(typedStyles).map(s => s.toLowerCase());
    for (const cs of citationStyles) {
      if (typed.some(t => cs.name.toLowerCase() === t || cs.slug.toLowerCase() === t || cs.bib_names?.some(bn => bn.toLowerCase() === t)))
        ids.add(cs.id);
    }
    return [...ids];
  };

  const buildFormatSpec = () => ({
    required_document_class: docClass.trim() || undefined,
    required_class_options: reqClassOptions ? splitTags(reqClassOptions) : undefined,
    forbidden_class_options: forbClassOptions ? splitTags(forbClassOptions) : undefined,
    allowed_class_options: allowedClassOptions ? splitTags(allowedClassOptions) : undefined,
    required_packages: reqPackages ? splitTags(reqPackages) : undefined,
    forbidden_packages: forbPackages ? splitTags(forbPackages) : undefined,
    required_font_size_pt: fontSize ? Number(fontSize) : undefined,
    required_column_count: columnCount ? Number(columnCount) : undefined,
    required_paper_size: paperSize.trim() || undefined,
    min_pages: minPages ? Number(minPages) : 0,
    max_pages: maxPages ? Number(maxPages) : undefined,
    min_words: minWords ? Number(minWords) : 0,
    max_words: maxWords ? Number(maxWords) : undefined,
    min_abstract_words: minAbstractWords ? Number(minAbstractWords) : undefined,
    max_abstract_words: maxAbstractWords ? Number(maxAbstractWords) : undefined,
    word_count_target: wordCountTarget,
    include_references_in_word_count: incRefs,
    include_appendices_in_word_count: incAppendices,
    include_footnotes_in_word_count: incFootnotes,
    title_required: titleRequired,
    min_authors: minAuthors ? Number(minAuthors) : 1,
    required_sections: reqSections ? splitTags(reqSections) : undefined,
    section_order: sectionOrder ? splitTags(sectionOrder) : undefined,
    allow_geometry_override: allowGeometry,
    allow_margin_setlength: allowMargin,
    allow_line_spacing_override: allowLineSpacing,
    allow_negative_vspace: allowNegVspace,
    allow_fontsize_override: allowFontsize,
  });

  const handleSave = async () => {
    if (!venue) return;
    setSaving(true); setSaveError('');
    try {
      const [newFs, newRs] = await Promise.all([
        updateFormatSpec(venue.id, buildFormatSpec()),
        updateReferenceSpec(venue.id, {
          citation_ordering: citationOrdering,
          verify_via_crossref: verifyCrossref,
          description: refDescription.trim() || undefined,
          accepted_style_ids: resolveStyleIds(),
          accepted_bib_styles: typedStyles ? splitTags(typedStyles) : [],
        }),
      ]);
      setVenue(v => v ? { ...v, format_spec: newFs, reference_spec: newRs } : v);
      setEditing(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    if (venue) populateFromVenue(venue);
    setSaveError('');
    setEditing(false);
  };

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

  const toggleStyle = (id: number) =>
    setSelectedStyleIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  const handleDelete = async () => {
    if (!venue) return;
    setDeleting(true); setDeleteError('');
    try {
      await deleteVenue(venue.id);
      onDeleted?.(venue.id);
      onClose();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete venue');
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  const handleGenerateDescription = async () => {
    if (!venue) return;
    setGeneratingDesc(true); setGenerateDescError('');
    try {
      const updated = await generateVenueDescription(venue.id);
      setVenue(updated);
    } catch (err) {
      setGenerateDescError(err instanceof Error ? err.message : 'Failed to generate description');
    } finally {
      setGeneratingDesc(false);
    }
  };

  const isOpen = Boolean(venueId);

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
        <div className="px-6 py-4 shrink-0" style={{ borderBottom: `1px solid ${theme.border}` }}>
          <div className="flex items-center justify-between">
            <div className="min-w-0 flex-1 pr-3">
              <h3 className="text-base font-semibold truncate" style={{ color: theme.text }}>{venue?.name ?? 'Venue Details'}</h3>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {venue && !editing && !confirmDelete && (
                <button
                  onClick={() => setEditing(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all hover:opacity-80"
                  style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}
                >
                  <Pencil size={12} /> Edit specs
                </button>
              )}
              {editing && (
                <>
                  <button onClick={handleCancelEdit} className="px-3 py-1.5 rounded-xl text-xs font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5" style={{ color: theme.muted }}>
                    Cancel
                  </button>
                  <button onClick={handleSave} disabled={saving}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all hover:opacity-80 disabled:opacity-40"
                    style={{ backgroundColor: theme.primary, color: 'white' }}>
                    <Check size={12} />{saving ? 'Saving…' : 'Save'}
                  </button>
                </>
              )}
              {venue && !venue.is_system && !editing && !confirmDelete && (
                <button
                  onClick={() => setConfirmDelete(true)}
                  className="p-2 rounded-xl transition-colors hover:bg-red-50 dark:hover:bg-red-950"
                  style={{ color: theme.danger ?? '#ef4444' }}
                  title="Delete venue"
                >
                  <Trash2 size={15} />
                </button>
              )}
              {confirmDelete && (
                <div className="flex items-center gap-2">
                  <span className="text-xs" style={{ color: theme.muted }}>Delete venue?</span>
                  <button onClick={() => { setConfirmDelete(false); setDeleteError(''); }}
                    className="px-2.5 py-1 rounded-lg text-xs transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                    style={{ color: theme.muted }}>
                    Cancel
                  </button>
                  <button onClick={handleDelete} disabled={deleting}
                    className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold transition-all hover:opacity-80 disabled:opacity-40"
                    style={{ backgroundColor: theme.danger ?? '#ef4444', color: 'white' }}>
                    <Trash2 size={11} />{deleting ? 'Deleting…' : 'Delete'}
                  </button>
                </div>
              )}
              <button onClick={onClose} className="p-2 rounded-xl transition-colors hover:bg-black/5 dark:hover:bg-white/5" style={{ color: theme.muted }}>
                <X size={16} />
              </button>
            </div>
          </div>
          {deleteError && (
            <p className="text-xs mt-2" style={{ color: theme.danger ?? '#ef4444' }}>{deleteError}</p>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {loading && (
            <div className="flex items-center justify-center py-16" style={{ color: theme.muted }}>
              <Loader2 className="w-5 h-5 animate-spin mr-3" />
              <span className="text-sm">Loading…</span>
            </div>
          )}

          {error && <p className="text-sm text-red-500 py-8 text-center">{error}</p>}

          {venue && !loading && !editing && (
            <>
              <div className="mb-4">
                {venue.description
                  ? <p className="text-sm leading-relaxed" style={{ color: theme.muted }}>{venue.description}</p>
                  : <p className="text-sm italic" style={{ color: theme.muted, opacity: 0.5 }}>No description yet.</p>
                }
                {venue.template_id && (
                  <button
                    onClick={handleGenerateDescription}
                    disabled={generatingDesc}
                    className="mt-2 flex items-center gap-1.5 text-xs font-medium transition-all hover:opacity-70 disabled:opacity-40"
                    style={{ color: theme.primary }}
                  >
                    {generatingDesc
                      ? <><Loader2 size={11} className="animate-spin" /> Generating…</>
                      : <><Cpu size={11} /> {venue.description ? 'Regenerate description' : 'Generate description'}</>
                    }
                  </button>
                )}
                {generateDescError && <p className="text-xs mt-1" style={{ color: theme.danger ?? '#ef4444' }}>{generateDescError}</p>}
              </div>
              {venue.format_spec
                ? <FormatSpecView spec={venue.format_spec} theme={theme} />
                : <div className="mt-4 p-4 rounded-xl text-sm text-center" style={{ backgroundColor: theme.innerBg, color: theme.muted }}>No format spec attached</div>
              }
              {venue.reference_spec
                ? <ReferenceSpecView spec={venue.reference_spec} theme={theme} />
                : <div className="mt-4 p-4 rounded-xl text-sm text-center" style={{ backgroundColor: theme.innerBg, color: theme.muted }}>No reference spec attached</div>
              }
            </>
          )}

          {venue && !loading && editing && (
            <div className="space-y-1">
              {saveError && <p className="text-xs mb-3" style={{ color: theme.danger ?? '#ef4444' }}>{saveError}</p>}

              {/* Format spec edit */}
              <EditSectionTitle open={showEditFormat} onToggle={() => setShowEditFormat(v => !v)} theme={theme}>
                Format Spec
              </EditSectionTitle>

              {showEditFormat && (
                <div className="space-y-3 pb-2">
                  <div>
                    <Label theme={theme}>Document class</Label>
                    <input value={docClass} onChange={(e) => setDocClass(e.target.value)}
                      placeholder="article, IEEEtran…" className="w-full rounded-xl border px-3 py-2 text-sm font-mono focus:outline-none" style={inp(theme)} />
                  </div>
                  <div>
                    <Label theme={theme}>Required class options</Label>
                    <TagInput value={reqClassOptions} onChange={setReqClassOptions} placeholder="twocolumn, 10pt…" theme={theme} />
                  </div>
                  <div>
                    <Label theme={theme}>Forbidden class options</Label>
                    <TagInput value={forbClassOptions} onChange={setForbClassOptions} theme={theme} />
                  </div>
                  <div>
                    <Label theme={theme}>Allowed class options</Label>
                    <TagInput value={allowedClassOptions} onChange={setAllowedClassOptions} theme={theme} />
                  </div>
                  <div>
                    <Label theme={theme}>Required packages</Label>
                    <TagInput value={reqPackages} onChange={setReqPackages} placeholder="graphicx, amsmath…" theme={theme} />
                  </div>
                  <div>
                    <Label theme={theme}>Forbidden packages</Label>
                    <TagInput value={forbPackages} onChange={setForbPackages} theme={theme} />
                  </div>

                  <div className="grid grid-cols-3 gap-3 pt-1">
                    <div>
                      <Label theme={theme}>Font size (pt)</Label>
                      <input type="number" value={fontSize} onChange={(e) => setFontSize(e.target.value)}
                        placeholder="10" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
                    </div>
                    <div>
                      <Label theme={theme}>Column count</Label>
                      <input type="number" value={columnCount} onChange={(e) => setColumnCount(e.target.value)}
                        placeholder="2" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
                    </div>
                    <div>
                      <Label theme={theme}>Paper size</Label>
                      <input value={paperSize} onChange={(e) => setPaperSize(e.target.value)}
                        placeholder="letter" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label theme={theme}>Min pages</Label>
                      <input type="number" value={minPages} onChange={(e) => setMinPages(e.target.value)}
                        placeholder="0" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
                    </div>
                    <div>
                      <Label theme={theme}>Max pages</Label>
                      <input type="number" value={maxPages} onChange={(e) => setMaxPages(e.target.value)}
                        placeholder="8" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
                    </div>
                    <div>
                      <Label theme={theme}>Min words</Label>
                      <input type="number" value={minWords} onChange={(e) => setMinWords(e.target.value)}
                        placeholder="0" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
                    </div>
                    <div>
                      <Label theme={theme}>Max words</Label>
                      <input type="number" value={maxWords} onChange={(e) => setMaxWords(e.target.value)}
                        placeholder="10000" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
                    </div>
                    <div>
                      <Label theme={theme}>Min abstract words</Label>
                      <input type="number" value={minAbstractWords} onChange={(e) => setMinAbstractWords(e.target.value)}
                        placeholder="0" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
                    </div>
                    <div>
                      <Label theme={theme}>Max abstract words</Label>
                      <input type="number" value={maxAbstractWords} onChange={(e) => setMaxAbstractWords(e.target.value)}
                        placeholder="250" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
                    </div>
                  </div>

                  <div>
                    <Label theme={theme}>Word count target</Label>
                    <select value={wordCountTarget} onChange={(e) => setWordCountTarget(e.target.value)}
                      className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)}>
                      <option value="BODY">Body only</option>
                      <option value="BODY_PLUS_ABSTRACT">Body + Abstract</option>
                      <option value="FULL_TEXT">Full text</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-1">
                    <CheckRow label="Count references in word count" checked={incRefs} onChange={setIncRefs} theme={theme} />
                    <CheckRow label="Count appendices in word count" checked={incAppendices} onChange={setIncAppendices} theme={theme} />
                    <CheckRow label="Count footnotes in word count" checked={incFootnotes} onChange={setIncFootnotes} theme={theme} />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <CheckRow label="Title required" checked={titleRequired} onChange={setTitleRequired} theme={theme} />
                    <div>
                      <Label theme={theme}>Min authors</Label>
                      <input type="number" value={minAuthors} onChange={(e) => setMinAuthors(e.target.value)}
                        placeholder="1" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
                    </div>
                  </div>

                  <div>
                    <Label theme={theme}>Required sections</Label>
                    <TagInput value={reqSections} onChange={setReqSections} placeholder="Abstract, Introduction, Conclusion…" theme={theme} />
                  </div>
                  <div>
                    <Label theme={theme}>Section order</Label>
                    <TagInput value={sectionOrder} onChange={setSectionOrder} placeholder="Abstract, Introduction, Related Work…" theme={theme} />
                  </div>

                  <div>
                    <Label theme={theme}>Override permissions</Label>
                    <div className="grid grid-cols-2 gap-1 mt-1">
                      <CheckRow label="Allow geometry override" checked={allowGeometry} onChange={setAllowGeometry} theme={theme} />
                      <CheckRow label="Allow margin setlength" checked={allowMargin} onChange={setAllowMargin} theme={theme} />
                      <CheckRow label="Allow line spacing override" checked={allowLineSpacing} onChange={setAllowLineSpacing} theme={theme} />
                      <CheckRow label="Allow negative vspace" checked={allowNegVspace} onChange={setAllowNegVspace} theme={theme} />
                      <CheckRow label="Allow fontsize override" checked={allowFontsize} onChange={setAllowFontsize} theme={theme} />
                    </div>
                  </div>
                </div>
              )}

              {/* Reference spec edit */}
              <EditSectionTitle open={showEditRef} onToggle={() => setShowEditRef(v => !v)} theme={theme}>
                Reference Spec
              </EditSectionTitle>

              {showEditRef && (
                <div className="space-y-3 pb-4">
                  <div>
                    <Label theme={theme}>Citation ordering</Label>
                    <select value={citationOrdering} onChange={(e) => setCitationOrdering(e.target.value)}
                      className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)}>
                      <option value="NONE">None</option>
                      <option value="NUMBERED">Numbered</option>
                      <option value="AUTHOR_YEAR">Author-Year</option>
                    </select>
                  </div>
                  <CheckRow label="Verify references via CrossRef" checked={verifyCrossref} onChange={setVerifyCrossref} theme={theme} />
                  <div>
                    <Label theme={theme}>Description (optional)</Label>
                    <input value={refDescription} onChange={(e) => setRefDescription(e.target.value)}
                      placeholder="IEEE citation style required…"
                      className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
                  </div>
                  <div>
                    <Label theme={theme}>Accepted bibliography styles</Label>
                    <TagInput value={typedStyles} onChange={setTypedStyles} placeholder="ieee, apalike, natbib…" theme={theme} />
                    <p className="text-[11px] mt-1" style={{ color: theme.muted }}>Comma-separated .bib style names</p>
                  </div>
                  {citationStyles.length > 0 && (
                    <div>
                      <Label theme={theme}>Or pick from known styles</Label>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {citationStyles.map(s => (
                          <button key={s.id} type="button" onClick={() => toggleStyle(s.id)}
                            className="text-xs font-semibold px-2.5 py-1 rounded-full border transition-all"
                            style={{
                              borderColor: selectedStyleIds.includes(s.id) ? theme.primary : theme.border,
                              backgroundColor: selectedStyleIds.includes(s.id) ? theme.chipBgHost : 'transparent',
                              color: selectedStyleIds.includes(s.id) ? theme.primary : theme.muted,
                            }}>
                            {s.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Duplicate section — always shown when venue loaded and not editing */}
          {venue && !loading && !editing && (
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
                    <input value={copyName} onChange={(e) => setCopyName(e.target.value)}
                      className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
                      style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text }} />
                  </div>
                  <div>
                    <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>Slug (auto from name if blank)</label>
                    <input value={copySlug} onChange={(e) => setCopySlug(e.target.value)}
                      placeholder={toSlug(copyName)}
                      className="w-full rounded-xl border px-3 py-2 text-sm font-mono focus:outline-none"
                      style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text }} />
                  </div>
                  {copyError && <p className="text-xs text-red-500">{copyError}</p>}
                  <button onClick={handleCopy} disabled={copying || !copyName.trim()}
                    className="w-full rounded-xl px-4 py-2 text-sm font-semibold transition-all hover:opacity-90 disabled:opacity-40"
                    style={{ backgroundColor: theme.primary, color: 'white' }}>
                    {copying ? 'Duplicating…' : 'Create duplicate'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
