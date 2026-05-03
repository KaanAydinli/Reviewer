'use client';

import { useState, useEffect } from 'react';
import { Layers, PenLine, ChevronLeft, ChevronDown, ChevronUp, RefreshCw, Check } from 'lucide-react';
import {
  createVenue, createVenueFromTemplate,
  listTemplates, listCitationStyles, extractTemplate,
  updateTemplateSpec, updateTemplateBibStyles,
} from '@/lib/api';
import type {
  VenueDetailOut, VenueSpecIn, TemplateOut,
  TemplateExtractOut, CitationStyleOut,
} from '@/lib/api';
import { CreateTemplateModal } from './CreateTemplateModal';

type Props = {
  open: boolean;
  theme: any;
  labId?: string;
  initialName?: string;
  initialDescription?: string;
  inline?: boolean;
  onClose: () => void;
  onCreated: (v: VenueDetailOut) => void;
};

type Mode = 'pick' | 'template' | 'manual';

const toSlug = (v: string) => v.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
const splitTags = (v: string) => v.split(',').map(s => s.trim()).filter(Boolean);

function inp(theme: any) {
  return { borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text };
}

function detectCitationOrdering(style?: string): 'NONE' | 'AUTHOR_YEAR' | 'NUMBERED' {
  if (!style) return 'NONE';
  const s = style.toLowerCase();
  if (['apa', 'apalike', 'chicago', 'harvard', 'natbib', 'author-year'].some((k) => s.includes(k))) {
    return 'AUTHOR_YEAR';
  }
  if (['ieee', 'acm', 'plain', 'abbrv', 'unsrt', 'alpha', 'numbered'].some((k) => s.includes(k))) {
    return 'NUMBERED';
  }
  return 'NONE';
}

function inferCitationStyleIds(style: string | undefined, citationStyles: CitationStyleOut[]): number[] {
  if (!style) return [];

  const normalized = style.toLowerCase();
  return citationStyles
    .filter((candidate) => {
      if (candidate.slug.toLowerCase() === normalized) return true;
      if (candidate.name.toLowerCase() === normalized) return true;
      if (normalized.includes(candidate.slug.toLowerCase())) return true;
      if (normalized.includes(candidate.name.toLowerCase())) return true;
      return candidate.bib_names.some((bibName) => {
        const lowerBibName = bibName.toLowerCase();
        return normalized === lowerBibName || normalized.includes(lowerBibName);
      });
    })
    .map((candidate) => candidate.id);
}

function Label({ children, theme }: { children: React.ReactNode; theme: any }) {
  return <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>{children}</label>;
}

function SectionTitle({ children, theme }: { children: React.ReactNode; theme: any }) {
  return (
    <p className="text-[10px] font-bold uppercase tracking-wider mt-5 mb-3 pb-1" style={{ color: theme.muted, borderBottom: `1px solid ${theme.border}` }}>
      {children}
    </p>
  );
}

function TagInput({ value, onChange, placeholder, theme }: { value: string; onChange: (v: string) => void; placeholder?: string; theme: any }) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder ?? 'comma-separated…'}
      className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
      style={inp(theme)}
    />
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

export function CreateVenueModal({ open, theme, labId, initialName, initialDescription, inline = false, onClose, onCreated }: Props) {
  const [mode, setMode] = useState<Mode>('pick');

  // shared
  const [name, setName] = useState(initialName ?? '');
  const [description, setDescription] = useState(initialDescription ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // remote data
  const [templates, setTemplates] = useState<TemplateOut[]>([]);
  const [citationStyles, setCitationStyles] = useState<CitationStyleOut[]>([]);

  // template path
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | ''>('');
  const [extracting, setExtracting] = useState(false);
  const [extracted, setExtracted] = useState<TemplateExtractOut | null>(null);
  const [candidates, setCandidates] = useState<string[]>([]);
  const [showRegisterTemplate, setShowRegisterTemplate] = useState(false);
  const [updatingTemplate, setUpdatingTemplate] = useState(false);
  const [templateUpdateDone, setTemplateUpdateDone] = useState(false);

  // existing specs path

  // manual — format spec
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

  // manual — reference spec
  const [showFormatSpec, setShowFormatSpec] = useState(true);
  const [showRefSpec, setShowRefSpec] = useState(true);
  const [citationOrdering, setCitationOrdering] = useState('NONE');
  const [verifyCrossref, setVerifyCrossref] = useState(true);
  const [refDescription, setRefDescription] = useState('');
  const [selectedStyleIds, setSelectedStyleIds] = useState<number[]>([]);
  const [typedStyles, setTypedStyles] = useState('');

  useEffect(() => {
    if (!open) return;
    listTemplates(labId).then(setTemplates).catch(() => {});
    listCitationStyles().then(setCitationStyles).catch(() => {});
  }, [open, labId]);

  useEffect(() => {
    if (!open) return;
    setName(initialName ?? '');
    setDescription(initialDescription ?? '');
  }, [open, initialName, initialDescription]);

  useEffect(() => {
    if (!selectedTemplateId || extracted || extracting) return;
    const tpl = templates.find(t => String(t.id) === String(selectedTemplateId));
    if (tpl?.status === 'ready') handleExtract();
  }, [selectedTemplateId, templates]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const reset = () => {
    setMode('pick'); setName(initialName ?? ''); setDescription(initialDescription ?? '');
    setSelectedTemplateId(''); setExtracted(null); setCandidates([]);
    setDocClass(''); setReqClassOptions(''); setForbClassOptions(''); setAllowedClassOptions('');
    setReqPackages(''); setForbPackages(''); setFontSize(''); setColumnCount(''); setPaperSize('');
    setMinPages(''); setMaxPages(''); setMinWords(''); setMaxWords(''); setMinAbstractWords(''); setMaxAbstractWords('');
    setWordCountTarget('BODY'); setIncRefs(false); setIncAppendices(false); setIncFootnotes(true);
    setTitleRequired(true); setMinAuthors('1'); setReqSections(''); setSectionOrder('');
    setAllowGeometry(true); setAllowMargin(true); setAllowLineSpacing(true);
    setAllowNegVspace(true); setAllowFontsize(true);
    setShowFormatSpec(true); setShowRefSpec(true);
    setCitationOrdering('NONE'); setVerifyCrossref(true); setRefDescription(''); setSelectedStyleIds([]); setTypedStyles('');
    setError('');
  };

  const handleClose = () => { reset(); onClose(); };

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
    min_pages: minPages ? Number(minPages) : undefined,
    max_pages: maxPages ? Number(maxPages) : undefined,
    min_words: minWords ? Number(minWords) : undefined,
    max_words: maxWords ? Number(maxWords) : undefined,
    min_abstract_words: minAbstractWords ? Number(minAbstractWords) : undefined,
    max_abstract_words: maxAbstractWords ? Number(maxAbstractWords) : undefined,
    word_count_target: wordCountTarget,
    include_references_in_word_count: incRefs,
    include_appendices_in_word_count: incAppendices,
    include_footnotes_in_word_count: incFootnotes,
    title_required: titleRequired,
    min_authors: minAuthors ? Number(minAuthors) : undefined,
    required_sections: reqSections ? splitTags(reqSections) : undefined,
    section_order: sectionOrder ? splitTags(sectionOrder) : undefined,
    allow_geometry_override: allowGeometry,
    allow_margin_setlength: allowMargin,
    allow_line_spacing_override: allowLineSpacing,
    allow_negative_vspace: allowNegVspace,
    allow_fontsize_override: allowFontsize,
  });

  const buildReferenceSpec = () => ({
    citation_ordering: citationOrdering,
    verify_via_crossref: verifyCrossref,
    description: refDescription.trim() || undefined,
    accepted_style_ids: resolveStyleIds(),
    accepted_bib_styles: typedStyles ? splitTags(typedStyles) : [],
  });

  const populateFromSpec = (spec: VenueSpecIn) => {
    setDocClass(spec.required_document_class ?? '');
    setReqClassOptions(spec.required_class_options?.join(', ') ?? '');
    setForbClassOptions(spec.forbidden_class_options?.join(', ') ?? '');
    setAllowedClassOptions(spec.allowed_class_options?.join(', ') ?? '');
    setReqPackages(spec.required_packages?.join(', ') ?? '');
    setForbPackages(spec.forbidden_packages?.join(', ') ?? '');
    setFontSize(spec.required_font_size_pt?.toString() ?? '');
    setColumnCount(spec.required_column_count?.toString() ?? '');
    setPaperSize(spec.required_paper_size ?? '');
    setMinPages(spec.min_pages?.toString() ?? '');
    setMaxPages(spec.max_pages?.toString() ?? '');
    setMinWords(spec.min_words?.toString() ?? '');
    setMaxWords(spec.max_words?.toString() ?? '');
    setMinAbstractWords(spec.min_abstract_words?.toString() ?? '');
    setMaxAbstractWords(spec.max_abstract_words?.toString() ?? '');
    if (spec.word_count_target) setWordCountTarget(spec.word_count_target);
    if (spec.include_references_in_word_count !== undefined) setIncRefs(spec.include_references_in_word_count);
    if (spec.include_appendices_in_word_count !== undefined) setIncAppendices(spec.include_appendices_in_word_count);
    if (spec.include_footnotes_in_word_count !== undefined) setIncFootnotes(spec.include_footnotes_in_word_count);
    if (spec.title_required !== undefined) setTitleRequired(spec.title_required);
    if (spec.min_authors !== undefined) setMinAuthors(spec.min_authors.toString());
    setReqSections(spec.required_sections?.join(', ') ?? '');
    setSectionOrder(spec.section_order?.join(', ') ?? '');
    if (spec.allow_geometry_override !== undefined) setAllowGeometry(spec.allow_geometry_override);
    if (spec.allow_margin_setlength !== undefined) setAllowMargin(spec.allow_margin_setlength);
    if (spec.allow_line_spacing_override !== undefined) setAllowLineSpacing(spec.allow_line_spacing_override);
    if (spec.allow_negative_vspace !== undefined) setAllowNegVspace(spec.allow_negative_vspace);
    if (spec.allow_fontsize_override !== undefined) setAllowFontsize(spec.allow_fontsize_override);
  };

  const applyDetectedReferenceStyle = (result: TemplateExtractOut) => {
    setVerifyCrossref(true);

    const ordering = detectCitationOrdering(result.detected_bib_style);
    setCitationOrdering(ordering);

    if (result.accepted_bib_styles?.length) {
      setTypedStyles(result.accepted_bib_styles.join(', '));
      setSelectedStyleIds([]);
    } else if (result.detected_bib_style) {
      setTypedStyles(result.detected_bib_style);
      const inferredStyleIds = inferCitationStyleIds(result.detected_bib_style, citationStyles);
      setSelectedStyleIds(inferredStyleIds);
    }
  };

  const handleExtract = async (mainFile?: string) => {
    if (!selectedTemplateId) return;
    setExtracting(true); setExtracted(null); setError(''); setCandidates([]);
    try {
      const result = await extractTemplate(Number(selectedTemplateId), mainFile);
      setExtracted(result);
      setTemplates((prev) => prev.map((template) => (
        template.id === result.id ? { ...template, ...result } : template
      )));
      populateFromSpec(result.format_spec_draft);
      applyDetectedReferenceStyle(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Extraction failed';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.candidates?.length) {
          setCandidates(parsed.candidates);
          setError(parsed.message ?? 'Multiple main file candidates found — pick one below.');
          return;
        }
      } catch { /* not JSON */ }
      setError(msg);
    } finally {
      setExtracting(false);
    }
  };

  const toggleStyle = (id: number) =>
    setSelectedStyleIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  const resolveStyleIds = (): number[] => {
    const ids = new Set(selectedStyleIds);
    const typed = splitTags(typedStyles).map(s => s.toLowerCase());
    for (const cs of citationStyles) {
      const matches = typed.some(t =>
        cs.name.toLowerCase() === t ||
        cs.slug.toLowerCase() === t ||
        cs.bib_names?.some((bn: string) => bn.toLowerCase() === t)
      );
      if (matches) ids.add(cs.id);
    }
    return [...ids];
  };

  const handleUpdateTemplate = async () => {
    if (!extracted) return;
    setUpdatingTemplate(true); setTemplateUpdateDone(false);
    try {
      await Promise.all([
        updateTemplateSpec(extracted.id, buildFormatSpec()),
        updateTemplateBibStyles(extracted.id, splitTags(typedStyles)),
      ]);
      setTemplateUpdateDone(true);
      setTimeout(() => setTemplateUpdateDone(false), 2500);
    } catch {
      // silently fail — not blocking venue creation
    } finally {
      setUpdatingTemplate(false);
    }
  };

  const handleSubmit = async () => {
    if (!name.trim()) { setError('Name is required.'); return; }
    if (mode === 'manual' && !docClass.trim()) { setError('Document class is required.'); return; }
    const slug = toSlug(name.trim());
    setLoading(true); setError('');
    try {
      let result: VenueDetailOut;

      if (mode === 'template' && extracted) {
        result = await createVenueFromTemplate({
          template_id: extracted.id,
          name: name.trim(), slug,
          description: description.trim() || undefined,
          lab_id: labId,
          format_spec: buildFormatSpec(),
          reference_spec: buildReferenceSpec(),
        });
      } else {
        result = await createVenue({
          name: name.trim(), slug,
          description: description.trim() || undefined,
          lab_id: labId,
          format_spec: buildFormatSpec(),
          reference_spec: buildReferenceSpec(),
        });
      }

      onCreated(result);
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create venue');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
    <div
      className={inline ? "border-t px-3 py-3" : "fixed inset-0 z-40 overflow-y-auto bg-black/40 backdrop-blur-sm"}
      style={inline ? { borderColor: theme.border } : undefined}
      onClick={inline ? undefined : handleClose}
    >
      <div className={inline ? "" : "flex min-h-full items-center justify-center p-4"}>
      <div
        className={`w-full ${inline ? 'rounded-xl' : 'max-w-xl rounded-2xl'} border shadow-xl`}
        style={{ borderColor: theme.border, backgroundColor: theme.surface, color: theme.text }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center gap-3 px-6 py-4" style={{ borderBottom: `1px solid ${theme.border}` }}>
          {mode !== 'pick' && (
            <button onClick={() => { setMode('pick'); setError(''); setExtracted(null); }}
              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              style={{ color: theme.muted }}>
              <ChevronLeft size={16} />
            </button>
          )}
          <div>
            <h2 className="text-base font-semibold">Create Venue</h2>
            <p className="text-xs mt-0.5" style={{ color: theme.muted }}>
              {mode === 'pick' && 'Choose how to set up this venue'}
              {mode === 'template' && 'Configure format & reference specs from a template'}
              {mode === 'manual' && 'Fill in every field manually'}
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-5">
          {showRegisterTemplate && inline ? (
            <CreateTemplateModal
              open
              theme={theme}
              labId={labId}
              inline
              onClose={() => setShowRegisterTemplate(false)}
              onCreated={(t) => {
                setTemplates((prev) => [t, ...prev.filter((template) => template.id !== t.id)]);
                setSelectedTemplateId(t.id);
                setExtracted(t);
                populateFromSpec(t.format_spec_draft);
                applyDetectedReferenceStyle(t);
                setShowRegisterTemplate(false);
              }}
            />
          ) : (
            <>

          {/* Mode picker */}
          {mode === 'pick' && (
            <div className="space-y-3">
              {[
                { key: 'template', icon: <Layers size={18} />, title: 'From Template', desc: 'Pick a template and configure its format and reference specs.' },
                { key: 'manual', icon: <PenLine size={18} />, title: 'Manual', desc: 'Fill in every format and reference spec field yourself.' },
              ].map(({ key, icon, title, desc }) => (
                <button key={key} onClick={() => setMode(key as Mode)}
                  className="w-full text-left flex items-start gap-4 p-4 rounded-xl border transition-all hover:shadow-sm active:scale-[0.99]"
                  style={{ borderColor: theme.border, backgroundColor: theme.innerBg }}>
                  <span style={{ color: theme.primary }} className="mt-0.5">{icon}</span>
                  <div>
                    <p className="text-sm font-semibold mb-0.5" style={{ color: theme.text }}>{title}</p>
                    <p className="text-xs" style={{ color: theme.muted }}>{desc}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Shared name + description (all modes except pick) */}
          {mode !== 'pick' && (
            <div className="space-y-3 mb-4">
              <div>
                <Label theme={theme}>Venue name</Label>
                <input value={name} onChange={(e) => setName(e.target.value)}
                  placeholder="ICML 2025" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
              </div>
              <div>
                <Label theme={theme}>Description (optional)</Label>
                <input value={description} onChange={(e) => setDescription(e.target.value)}
                  placeholder="International Conference on Machine Learning"
                  className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
              </div>
            </div>
          )}

          {/* Template path */}
          {mode === 'template' && (
            <div className="space-y-4">
              <div>
                <Label theme={theme}>Template</Label>
                <div className="flex gap-2">
                  <select value={selectedTemplateId} onChange={(e) => {
                    setSelectedTemplateId(e.target.value as any);
                    setExtracted(null); setCandidates([]); setError('');
                  }}
                    className="flex-1 rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)}>
                    <option value="">Select a template…</option>
                    {templates.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.status === 'ready' ? '✓ ' : t.status === 'failed' ? '✗ ' : '◷ '}
                        {t.name}
                      </option>
                    ))}
                  </select>
                  {selectedTemplateId && templates.find(t => String(t.id) === String(selectedTemplateId))?.status !== 'ready' && (
                    <button onClick={() => handleExtract()} disabled={!selectedTemplateId || extracting}
                      className="px-4 py-2 rounded-xl text-xs font-semibold transition-all hover:opacity-80 disabled:opacity-40"
                      style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}>
                      {extracting ? 'Parsing…' : 'Configure'}
                    </button>
                  )}
                  {selectedTemplateId && templates.find(t => String(t.id) === String(selectedTemplateId))?.status === 'ready' && !extracted && (
                    <button onClick={() => handleExtract()} disabled={extracting}
                      className="px-4 py-2 rounded-xl text-xs font-semibold transition-all hover:opacity-80 disabled:opacity-40"
                      style={{ backgroundColor: theme.chipBgHost, color: '#22c55e' }}>
                      {extracting ? 'Loading…' : '✓ Ready'}
                    </button>
                  )}
                </div>
                <button onClick={() => setShowRegisterTemplate(true)}
                  className="mt-2 text-xs transition-colors hover:underline"
                  style={{ color: theme.muted }}>
                  + Register a new template
                </button>
              </div>

              {extracted && (
                <p className="text-xs px-1" style={{ color: theme.muted }}>
                  Spec pre-filled from template — edit below before creating.
                  {extracted.detected_bib_style && (
                    <span className="ml-1">Detected bib style: <strong>{extracted.detected_bib_style}</strong>{extracted.detected_bib_style_confidence !== undefined ? ` (${Math.round(extracted.detected_bib_style_confidence * 100)}%)` : ''}.</span>
                  )}
                </p>
              )}

              {candidates.length > 0 && (
                <div className="mt-3 space-y-2">
                  <p className="text-xs font-medium" style={{ color: theme.muted }}>Multiple .tex files found — pick the main one:</p>
                  {candidates.map((c) => (
                    <button key={c} type="button" onClick={() => handleExtract(c)} disabled={extracting}
                      className="w-full text-left px-3 py-2 rounded-xl border text-xs font-mono transition-all hover:opacity-80 disabled:opacity-40"
                      style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text }}>
                      {c}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Format + reference spec form — shown for both template (once extracted) and manual */}
          {(mode === 'manual' || (mode === 'template' && !!extracted)) && (
            <div>
              <button
                type="button"
                onClick={() => setShowFormatSpec(v => !v)}
                className="flex items-center gap-2 w-full mt-4 mb-1"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.muted }}>Format Spec</span>
                {showFormatSpec ? <ChevronUp size={12} style={{ color: theme.muted }} /> : <ChevronDown size={12} style={{ color: theme.muted }} />}
              </button>
              {showFormatSpec && <><SectionTitle theme={theme}>Document &amp; Class</SectionTitle>
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>
                    Document class{mode === 'manual' && <span style={{ color: theme.danger }}> *</span>}
                  </label>
                  <input value={docClass} onChange={(e) => setDocClass(e.target.value)}
                    placeholder="e.g. article, IEEEtran" className="w-full rounded-xl border px-3 py-2 text-sm font-mono focus:outline-none" style={inp(theme)} />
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
              </div>

              <SectionTitle theme={theme}>Layout</SectionTitle>
              <div className="grid grid-cols-3 gap-3">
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
                    placeholder="letter, a4" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
                </div>
              </div>

              <SectionTitle theme={theme}>Content Limits</SectionTitle>
              <div className="grid grid-cols-2 gap-3 mb-3">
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
              <div className="mb-3">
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

              <SectionTitle theme={theme}>Authorship &amp; Sections</SectionTitle>
              <div className="grid grid-cols-2 gap-3 mb-3">
                <CheckRow label="Title required" checked={titleRequired} onChange={setTitleRequired} theme={theme} />
                <div>
                  <Label theme={theme}>Min authors</Label>
                  <input type="number" value={minAuthors} onChange={(e) => setMinAuthors(e.target.value)}
                    placeholder="1" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)} />
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <Label theme={theme}>Required sections</Label>
                  <TagInput value={reqSections} onChange={setReqSections} placeholder="Abstract, Introduction, Conclusion…" theme={theme} />
                </div>
                <div>
                  <Label theme={theme}>Section order</Label>
                  <TagInput value={sectionOrder} onChange={setSectionOrder} placeholder="Abstract, Introduction, Related Work…" theme={theme} />
                </div>
              </div>

              <SectionTitle theme={theme}>Override Permissions</SectionTitle>
              <div className="grid grid-cols-2 gap-1">
                <CheckRow label="Allow geometry override" checked={allowGeometry} onChange={setAllowGeometry} theme={theme} />
                <CheckRow label="Allow margin setlength" checked={allowMargin} onChange={setAllowMargin} theme={theme} />
                <CheckRow label="Allow line spacing override" checked={allowLineSpacing} onChange={setAllowLineSpacing} theme={theme} />
                <CheckRow label="Allow negative vspace" checked={allowNegVspace} onChange={setAllowNegVspace} theme={theme} />
                <CheckRow label="Allow fontsize override" checked={allowFontsize} onChange={setAllowFontsize} theme={theme} />
              </div>
              </>}

              <button
                type="button"
                onClick={() => setShowRefSpec(v => !v)}
                className="flex items-center gap-2 w-full mt-4 mb-1"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.muted }}>Reference Spec</span>
                {showRefSpec ? <ChevronUp size={12} style={{ color: theme.muted }} /> : <ChevronDown size={12} style={{ color: theme.muted }} />}
              </button>
              {showRefSpec && <div className="space-y-3">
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
              </div>}
            </div>
          )}

          {mode === 'template' && extracted && !extracted.is_system && (
            <div className="mt-5 pt-4" style={{ borderTop: `1px solid ${theme.border}` }}>
              <button
                type="button"
                onClick={handleUpdateTemplate}
                disabled={updatingTemplate}
                className="flex items-center gap-2 text-xs px-3 py-2 rounded-xl border transition-all hover:opacity-80 disabled:opacity-40"
                style={{ borderColor: theme.border, color: templateUpdateDone ? '#22c55e' : theme.muted, backgroundColor: theme.innerBg }}
              >
                {templateUpdateDone ? <Check size={12} /> : <RefreshCw size={12} className={updatingTemplate ? 'animate-spin' : ''} />}
                {templateUpdateDone ? 'Template defaults updated' : updatingTemplate ? 'Updating…' : 'Update template defaults'}
              </button>
              <p className="text-[11px] mt-1.5" style={{ color: theme.muted, opacity: 0.6 }}>
                Saves current spec values back to the template so future venues start with these defaults.
              </p>
            </div>
          )}

          {error && <p className="text-xs mt-4" style={{ color: theme.danger }}>{error}</p>}
            </>
          )}
        </div>

        {mode !== 'pick' && !showRegisterTemplate && (
          <div className="flex gap-3 px-6 py-4" style={{ borderTop: `1px solid ${theme.border}` }}>
            <button onClick={handleClose}
              className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5"
              style={{ color: theme.muted }}>
              {inline ? 'Back' : 'Cancel'}
            </button>
            <button onClick={handleSubmit} disabled={loading || (mode === 'template' && !extracted)}
              className="flex-[2] rounded-xl px-4 py-2.5 text-sm font-bold transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-40"
              style={{ backgroundColor: theme.primary, color: 'white' }}>
              {loading ? 'Creating…' : 'Create Venue'}
            </button>
          </div>
        )}
      </div>
      </div>
    </div>

    {!inline && (
      <CreateTemplateModal
        open={showRegisterTemplate}
        theme={theme}
        labId={labId}
        onClose={() => setShowRegisterTemplate(false)}
        onCreated={(t) => {
          setTemplates((prev) => [t, ...prev.filter((template) => template.id !== t.id)]);
          setSelectedTemplateId(t.id);
          setExtracted(t);
          populateFromSpec(t.format_spec_draft);
          applyDetectedReferenceStyle(t);
          setShowRegisterTemplate(false);
        }}
      />
    )}
    </>
  );
}
