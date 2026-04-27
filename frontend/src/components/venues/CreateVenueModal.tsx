'use client';

import { useState, useEffect } from 'react';
import { Layers, Database, PenLine, ChevronLeft } from 'lucide-react';
import {
  createVenue, createVenueFromTemplate,
  listTemplates, listFormatSpecs, listReferenceSpecs,
  listCitationStyles, extractTemplate,
} from '@/lib/api';
import type {
  VenueDetailOut, TemplateOut, FormatSpecOut, ReferenceSpecOut,
  TemplateExtractOut, CitationStyleOut,
} from '@/lib/api';
import { CreateTemplateModal } from './CreateTemplateModal';

type Props = {
  open: boolean;
  theme: any;
  labId?: number;
  onClose: () => void;
  onCreated: (v: VenueDetailOut) => void;
  onExtracted?: (extract: TemplateExtractOut) => void;
};

type Mode = 'pick' | 'template' | 'existing' | 'manual';

const toSlug = (v: string) => v.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
const splitTags = (v: string) => v.split(',').map(s => s.trim()).filter(Boolean);

function inp(theme: any) {
  return { borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text };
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

function FieldRow({ label, value, theme }: { label: string; value: React.ReactNode; theme: any }) {
  const empty = value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
  return (
    <div className="flex justify-between items-start gap-4 py-2 border-b" style={{ borderColor: theme.border }}>
      <span className="text-xs font-medium shrink-0 w-44" style={{ color: theme.muted }}>{label}</span>
      <span className="text-xs text-right" style={{ color: empty ? theme.muted : theme.text, opacity: empty ? 0.4 : 1 }}>
        {empty ? '— not set' : Array.isArray(value) ? value.join(', ') : String(value)}
      </span>
    </div>
  );
}

function BoolRow({ label, value, theme }: { label: string; value: boolean; theme: any }) {
  return (
    <div className="flex justify-between items-start gap-4 py-2 border-b" style={{ borderColor: theme.border }}>
      <span className="text-xs font-medium shrink-0 w-44" style={{ color: theme.muted }}>{label}</span>
      <span className="text-xs font-semibold" style={{ color: value ? '#22c55e' : '#ef4444' }}>{value ? 'Yes' : 'No'}</span>
    </div>
  );
}

function FormatSpecPreview({ spec, theme }: { spec: FormatSpecOut; theme: any }) {
  return (
    <div className="mt-2 rounded-xl p-3 overflow-y-auto max-h-52" style={{ backgroundColor: theme.innerBg }}>
      <FieldRow label="Document class" value={spec.required_document_class} theme={theme} />
      <FieldRow label="Required packages" value={spec.required_packages} theme={theme} />
      <FieldRow label="Forbidden packages" value={spec.forbidden_packages} theme={theme} />
      <FieldRow label="Font size (pt)" value={spec.required_font_size_pt} theme={theme} />
      <FieldRow label="Column count" value={spec.required_column_count} theme={theme} />
      <FieldRow label="Paper size" value={spec.required_paper_size} theme={theme} />
      <FieldRow label="Max pages" value={spec.max_pages} theme={theme} />
      <FieldRow label="Max words" value={spec.max_words} theme={theme} />
      <FieldRow label="Word count target" value={spec.word_count_target} theme={theme} />
      <FieldRow label="Required sections" value={spec.required_sections} theme={theme} />
      <BoolRow label="Allow geometry override" value={spec.allow_geometry_override} theme={theme} />
      <BoolRow label="Allow fontsize override" value={spec.allow_fontsize_override} theme={theme} />
    </div>
  );
}

function ReferenceSpecPreview({ spec, theme }: { spec: ReferenceSpecOut; theme: any }) {
  return (
    <div className="mt-2 rounded-xl p-3" style={{ backgroundColor: theme.innerBg }}>
      <FieldRow label="Citation ordering" value={spec.citation_ordering} theme={theme} />
      <BoolRow label="Verify via CrossRef" value={spec.verify_via_crossref} theme={theme} />
      <FieldRow label="Description" value={spec.description} theme={theme} />
      {spec.accepted_styles.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {spec.accepted_styles.map((s) => (
            <span key={s.id} className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
              style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}>{s.name}</span>
          ))}
        </div>
      )}
    </div>
  );
}

export function CreateVenueModal({ open, theme, labId, onClose, onCreated, onExtracted }: Props) {
  const [mode, setMode] = useState<Mode>('pick');

  // shared
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // remote data
  const [templates, setTemplates] = useState<TemplateOut[]>([]);
  const [formatSpecs, setFormatSpecs] = useState<FormatSpecOut[]>([]);
  const [referenceSpecs, setReferenceSpecs] = useState<ReferenceSpecOut[]>([]);
  const [citationStyles, setCitationStyles] = useState<CitationStyleOut[]>([]);

  // template path
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | ''>('');
  const [extracting, setExtracting] = useState(false);
  const [extracted, setExtracted] = useState<TemplateExtractOut | null>(null);
  const [tplCitationOrdering, setTplCitationOrdering] = useState('NONE');
  const [tplVerifyCrossref, setTplVerifyCrossref] = useState(false);
  const [showRegisterTemplate, setShowRegisterTemplate] = useState(false);

  // existing specs path
  const [selectedFsId, setSelectedFsId] = useState<number | ''>('');
  const [selectedRsId, setSelectedRsId] = useState<number | ''>('');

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
  const [citationOrdering, setCitationOrdering] = useState('NONE');
  const [verifyCrossref, setVerifyCrossref] = useState(false);
  const [refDescription, setRefDescription] = useState('');
  const [selectedStyleIds, setSelectedStyleIds] = useState<number[]>([]);

  useEffect(() => {
    if (!open) return;
    listTemplates().then(setTemplates).catch(() => {});
    listFormatSpecs(labId).then(setFormatSpecs).catch(() => {});
    listReferenceSpecs(labId).then(setReferenceSpecs).catch(() => {});
    listCitationStyles().then(setCitationStyles).catch(() => {});
  }, [open, labId]);

  useEffect(() => {
    if (!selectedTemplateId) return;
    const tpl = templates.find(t => String(t.id) === String(selectedTemplateId));
    if (tpl?.status === 'ready' && !extracted && !extracting) handleExtract();
  }, [selectedTemplateId]);

  if (!open) return null;

  const reset = () => {
    setMode('pick'); setName(''); setDescription('');
    setSelectedTemplateId(''); setExtracted(null);
    setTplCitationOrdering('NONE'); setTplVerifyCrossref(false);
    setSelectedFsId(''); setSelectedRsId('');
    setDocClass(''); setReqClassOptions(''); setForbClassOptions(''); setAllowedClassOptions('');
    setReqPackages(''); setForbPackages(''); setFontSize(''); setColumnCount(''); setPaperSize('');
    setMinPages(''); setMaxPages(''); setMinWords(''); setMaxWords('');
    setWordCountTarget('BODY'); setIncRefs(false); setIncAppendices(false); setIncFootnotes(true);
    setTitleRequired(true); setMinAuthors('1'); setReqSections(''); setSectionOrder('');
    setAllowGeometry(true); setAllowMargin(true); setAllowLineSpacing(true);
    setAllowNegVspace(true); setAllowFontsize(true);
    setCitationOrdering('NONE'); setVerifyCrossref(false); setRefDescription(''); setSelectedStyleIds([]);
    setError('');
  };

  const handleClose = () => { reset(); onClose(); };

  const handleExtract = async () => {
    if (!selectedTemplateId) return;
    setExtracting(true); setExtracted(null); setError('');
    try {
      const result = await extractTemplate(Number(selectedTemplateId));
      setExtracted(result);
      onExtracted?.(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Extraction failed');
    } finally {
      setExtracting(false);
    }
  };

  const toggleStyle = (id: number) =>
    setSelectedStyleIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  const handleSubmit = async () => {
    if (!name.trim()) { setError('Name is required.'); return; }
    const slug = toSlug(name.trim());
    setLoading(true); setError('');
    try {
      let result: VenueDetailOut;

      if (mode === 'template' && extracted) {
        result = await createVenueFromTemplate({
          template_id: extracted.id,
          name: name.trim(), slug,
          description: description.trim() || undefined,
          format_spec: extracted.format_spec_draft,
          reference_spec: { citation_ordering: tplCitationOrdering, verify_via_crossref: tplVerifyCrossref },
        });
      } else if (mode === 'existing') {
        const fs = formatSpecs.find(s => s.id === Number(selectedFsId));
        const rs = referenceSpecs.find(s => s.id === Number(selectedRsId));
        result = await createVenue({
          name: name.trim(), slug,
          description: description.trim() || undefined,
          format_spec: fs ? {
            required_document_class: fs.required_document_class,
            required_packages: fs.required_packages,
            forbidden_packages: fs.forbidden_packages,
            max_pages: fs.max_pages, max_words: fs.max_words,
            word_count_target: fs.word_count_target,
            required_sections: fs.required_sections,
          } : {},
          reference_spec: rs ? {
            citation_ordering: rs.citation_ordering,
            verify_via_crossref: rs.verify_via_crossref,
            accepted_style_ids: rs.accepted_styles.map(s => s.id),
            description: rs.description,
          } : {},
        });
      } else {
        result = await createVenue({
          name: name.trim(), slug,
          description: description.trim() || undefined,
          format_spec: {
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
          },
          reference_spec: {
            citation_ordering: citationOrdering,
            verify_via_crossref: verifyCrossref,
            description: refDescription.trim() || undefined,
            accepted_style_ids: selectedStyleIds.length ? selectedStyleIds : undefined,
          },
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

  const selectedFs = formatSpecs.find(s => s.id === Number(selectedFsId));
  const selectedRs = referenceSpecs.find(s => s.id === Number(selectedRsId));

  return (
    <>
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={handleClose}>
      <div
        className="w-full max-w-xl rounded-2xl border shadow-xl flex flex-col"
        style={{ borderColor: theme.border, backgroundColor: theme.surface, color: theme.text, maxHeight: '90vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center gap-3 px-6 py-4 shrink-0" style={{ borderBottom: `1px solid ${theme.border}` }}>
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
              {mode === 'existing' && 'Attach existing specs from this lab'}
              {mode === 'manual' && 'Fill in every field manually'}
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 px-6 py-5">

          {/* Mode picker */}
          {mode === 'pick' && (
            <div className="space-y-3">
              {[
                { key: 'template', icon: <Layers size={18} />, title: 'From Template', desc: 'Pick a template and configure its format and reference specs.' },
                { key: 'existing', icon: <Database size={18} />, title: 'From Existing Specs', desc: 'Attach format and reference specs already saved in this lab.' },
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
                    setExtracted(null);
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
                    <button onClick={handleExtract} disabled={!selectedTemplateId || extracting}
                      className="px-4 py-2 rounded-xl text-xs font-semibold transition-all hover:opacity-80 disabled:opacity-40"
                      style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}>
                      {extracting ? 'Parsing…' : 'Configure'}
                    </button>
                  )}
                  {selectedTemplateId && templates.find(t => String(t.id) === String(selectedTemplateId))?.status === 'ready' && !extracted && (
                    <button onClick={handleExtract} disabled={extracting}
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
                <>
                  <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${theme.border}` }}>
                    <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider" style={{ backgroundColor: theme.innerBg, color: theme.muted }}>
                      Format Spec
                    </div>
                    <div className="px-3 pb-2 max-h-52 overflow-y-auto">
                      <FieldRow label="Document class" value={extracted.format_spec_draft.required_document_class} theme={theme} />
                      <FieldRow label="Required packages" value={extracted.format_spec_draft.required_packages} theme={theme} />
                      <FieldRow label="Forbidden packages" value={extracted.format_spec_draft.forbidden_packages} theme={theme} />
                      <FieldRow label="Font size (pt)" value={extracted.format_spec_draft.required_font_size_pt} theme={theme} />
                      <FieldRow label="Column count" value={extracted.format_spec_draft.required_column_count} theme={theme} />
                      <FieldRow label="Paper size" value={extracted.format_spec_draft.required_paper_size} theme={theme} />
                      <FieldRow label="Max pages" value={extracted.format_spec_draft.max_pages} theme={theme} />
                      <FieldRow label="Max words" value={extracted.format_spec_draft.max_words} theme={theme} />
                      <FieldRow label="Required sections" value={extracted.format_spec_draft.required_sections} theme={theme} />
                      {extracted.detected_bib_style && (
                        <FieldRow label="Detected bib style" value={`${extracted.detected_bib_style}${extracted.detected_bib_style_confidence !== undefined ? ` (${Math.round(extracted.detected_bib_style_confidence * 100)}%)` : ''}`} theme={theme} />
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 items-end">
                    <div>
                      <Label theme={theme}>Citation ordering</Label>
                      <select value={tplCitationOrdering} onChange={(e) => setTplCitationOrdering(e.target.value)}
                        className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)}>
                        <option value="NONE">None</option>
                        <option value="NUMBERED">Numbered</option>
                        <option value="AUTHOR_YEAR">Author-Year</option>
                      </select>
                    </div>
                    <CheckRow label="Verify via CrossRef" checked={tplVerifyCrossref} onChange={setTplVerifyCrossref} theme={theme} />
                  </div>
                </>
              )}
            </div>
          )}

          {/* Existing specs path */}
          {mode === 'existing' && (
            <div className="space-y-4">
              <div>
                <Label theme={theme}>Format Spec</Label>
                <select value={selectedFsId} onChange={(e) => setSelectedFsId(e.target.value as any)}
                  className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)}>
                  <option value="">None</option>
                  {formatSpecs.map(s => <option key={s.id} value={s.id}>#{s.id} — {s.required_document_class ?? 'no document class'}</option>)}
                </select>
                {selectedFs && <FormatSpecPreview spec={selectedFs} theme={theme} />}
              </div>
              <div>
                <Label theme={theme}>Reference Spec</Label>
                <select value={selectedRsId} onChange={(e) => setSelectedRsId(e.target.value as any)}
                  className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp(theme)}>
                  <option value="">None</option>
                  {referenceSpecs.map(s => <option key={s.id} value={s.id}>#{s.id} — {s.citation_ordering}</option>)}
                </select>
                {selectedRs && <ReferenceSpecPreview spec={selectedRs} theme={theme} />}
              </div>
            </div>
          )}

          {/* Manual path — full form */}
          {mode === 'manual' && (
            <div>
              <SectionTitle theme={theme}>Document &amp; Class</SectionTitle>
              <div className="space-y-3">
                <div>
                  <Label theme={theme}>Document class</Label>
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

              <SectionTitle theme={theme}>Reference Spec</SectionTitle>
              <div className="space-y-3">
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
                {citationStyles.length > 0 && (
                  <div>
                    <Label theme={theme}>Accepted citation styles</Label>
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
            </div>
          )}

          {error && <p className="text-xs mt-4" style={{ color: theme.danger }}>{error}</p>}
        </div>

        {/* Footer */}
        {mode !== 'pick' && (
          <div className="flex gap-3 px-6 py-4 shrink-0" style={{ borderTop: `1px solid ${theme.border}` }}>
            <button onClick={handleClose}
              className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5"
              style={{ color: theme.muted }}>
              Cancel
            </button>
            <button onClick={handleSubmit} disabled={loading || (mode === 'template' && !extracted)}
              className="flex-[2] rounded-xl px-4 py-2.5 text-sm font-bold transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
              style={{ backgroundColor: theme.primary, color: 'white' }}>
              {loading ? 'Creating…' : 'Create Venue'}
            </button>
          </div>
        )}
      </div>
    </div>

    <CreateTemplateModal
      open={showRegisterTemplate}
      theme={theme}
      onClose={() => setShowRegisterTemplate(false)}
      onCreated={(t) => {
        setTemplates((prev) => [...prev, t]);
        setSelectedTemplateId(t.id);
        setExtracted(t);
        setShowRegisterTemplate(false);
      }}
    />
    </>
  );
}
