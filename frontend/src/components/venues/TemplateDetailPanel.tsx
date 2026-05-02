'use client';

import { useEffect, useState } from 'react';
import { X, ExternalLink, FileText, RefreshCw, Pencil, Check, ChevronDown, ChevronUp, Copy } from 'lucide-react';
import { retryTemplate, updateTemplateSpec, updateTemplateBibStyles, copyTemplate, getTemplateMainFileCandidates } from '@/lib/api';
import type { TemplateOut, VenueSpecIn } from '@/lib/api';

type Props = {
  template: TemplateOut | null;
  onClose: () => void;
  onStatusChange: (updated: TemplateOut) => void;
  onCreated: (t: TemplateOut) => void;
  labId?: string;
  theme: any;
};

const STATUS_BADGE: Record<TemplateOut['status'], { label: string; colors: string }> = {
  ready:   { label: 'Ready',   colors: 'bg-green-100 text-green-700' },
  pending: { label: 'Pending', colors: 'bg-amber-100 text-amber-700' },
  failed:  { label: 'Failed',  colors: 'bg-red-100 text-red-600' },
};

function overleafProjectUrl(gitUrl: string): string {
  const match = gitUrl.match(/git\.overleaf\.com\/([a-f0-9]+)/i);
  return match ? `https://www.overleaf.com/project/${match[1]}` : gitUrl;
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

function SectionTitle({ children, theme }: { children: React.ReactNode; theme: any }) {
  return (
    <div className="flex items-center gap-2 mt-6 mb-2">
      <FileText size={12} style={{ color: theme.primary }} />
      <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: theme.muted }}>{children}</h4>
    </div>
  );
}

function inp(theme: any) {
  return { borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text };
}

function TagInput({ value, onChange, theme, placeholder }: { value: string; onChange: (v: string) => void; theme: any; placeholder?: string }) {
  return (
    <input value={value} onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder ?? 'comma-separated…'}
      className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
      style={inp(theme)} />
  );
}

function NumInput({ value, onChange, theme, placeholder }: { value: string; onChange: (v: string) => void; theme: any; placeholder?: string }) {
  return (
    <input type="number" value={value} onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
      style={inp(theme)} />
  );
}


function EditLabel({ children, theme }: { children: React.ReactNode; theme: any }) {
  return <label className="text-[11px] font-medium mb-1 block" style={{ color: theme.muted }}>{children}</label>;
}

function splitTags(v: string) { return v.split(',').map(s => s.trim()).filter(Boolean); }
function joinTags(v?: string[]) { return v?.join(', ') ?? ''; }

function specToForm(s: VenueSpecIn) {
  return {
    docClass: s.required_document_class ?? '',
    reqClassOpts: joinTags(s.required_class_options),
    forbClassOpts: joinTags(s.forbidden_class_options),
    allowedClassOpts: joinTags(s.allowed_class_options),
    reqPackages: joinTags(s.required_packages),
    forbPackages: joinTags(s.forbidden_packages),
    fontSize: s.required_font_size_pt?.toString() ?? '',
    columnCount: s.required_column_count?.toString() ?? '',
    paperSize: s.required_paper_size ?? '',
    maxPages: s.max_pages?.toString() ?? '',
    maxWords: s.max_words?.toString() ?? '',
    minAbstractWords: s.min_abstract_words?.toString() ?? '',
    maxAbstractWords: s.max_abstract_words?.toString() ?? '',
    reqSections: joinTags(s.required_sections),
    sectionOrder: joinTags(s.section_order),
  };
}

function formToSpec(f: ReturnType<typeof specToForm>): VenueSpecIn {
  return {
    required_document_class: f.docClass.trim() || undefined,
    required_class_options: f.reqClassOpts ? splitTags(f.reqClassOpts) : undefined,
    forbidden_class_options: f.forbClassOpts ? splitTags(f.forbClassOpts) : undefined,
    allowed_class_options: f.allowedClassOpts ? splitTags(f.allowedClassOpts) : undefined,
    required_packages: f.reqPackages ? splitTags(f.reqPackages) : undefined,
    forbidden_packages: f.forbPackages ? splitTags(f.forbPackages) : undefined,
    required_font_size_pt: f.fontSize ? Number(f.fontSize) : undefined,
    required_column_count: f.columnCount ? Number(f.columnCount) : undefined,
    required_paper_size: f.paperSize.trim() || undefined,
    max_pages: f.maxPages ? Number(f.maxPages) : undefined,
    max_words: f.maxWords ? Number(f.maxWords) : undefined,
    min_abstract_words: f.minAbstractWords ? Number(f.minAbstractWords) : undefined,
    max_abstract_words: f.maxAbstractWords ? Number(f.maxAbstractWords) : undefined,
    required_sections: f.reqSections ? splitTags(f.reqSections) : undefined,
    section_order: f.sectionOrder ? splitTags(f.sectionOrder) : undefined,
  };
}

const emptyForm = () => specToForm({});

export function TemplateDetailPanel({ template, onClose, onStatusChange, onCreated, labId, theme }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [candidates, setCandidates] = useState<string[]>([]);
  const [mainFile, setMainFile] = useState('');

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const [showChangeMainFile, setShowChangeMainFile] = useState(false);
  const [newMainFile, setNewMainFile] = useState('');
  const [reextracting, setReextracting] = useState(false);
  const [loadingCandidates, setLoadingCandidates] = useState(false);

  const [showCopy, setShowCopy] = useState(false);
  const [copyName, setCopyName] = useState('');
  const [copyMainFile, setCopyMainFile] = useState('');
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState('');

  const [bibStylesInput, setBibStylesInput] = useState('');
  const [savingBibStyles, setSavingBibStyles] = useState(false);
  const [bibStylesError, setBibStylesError] = useState('');
  const [editingBibStyles, setEditingBibStyles] = useState(false);

  useEffect(() => {
    if (!template) { setError(''); setCandidates([]); setEditing(false); setEditingBibStyles(false); return; }
    setEditing(false); setSaveError(''); setEditingBibStyles(false); setBibStylesError('');
    if (template.main_file) setMainFile(template.main_file);
    setBibStylesInput(
      template.accepted_bib_styles?.length
        ? template.accepted_bib_styles.join(', ')
        : (template.detected_bib_style ?? '')
    );

    // If spec_override already stored — no need to call API
    if (template.spec_override) {
      setForm(specToForm(template.spec_override));
      return;
    }
    if (template.status === 'ready') loadExtract(template.id);
    else { setError(''); setCandidates([]); }
  }, [template?.id]);

  const loadExtract = async (id: number, selectedMainFile?: string) => {
    setLoading(true); setError(''); setCandidates([]);
    try {
      const result = await retryTemplate(id, selectedMainFile || mainFile || undefined);
      setForm(specToForm(result.format_spec_draft));
      if (result.main_file) setMainFile(result.main_file);
      onStatusChange({
        ...template!,
        status: 'ready',
        main_file: result.main_file ?? template!.main_file,
        spec_override: result.format_spec_draft,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load spec';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.candidates?.length) {
          setCandidates(parsed.candidates);
          setError(parsed.message ?? 'Multiple main file candidates found — pick one below.');
          onStatusChange({ ...template!, status: 'failed' });
          return;
        }
      } catch { /* not JSON */ }
      setError(msg);
      onStatusChange({ ...template!, status: 'failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!template) return;
    setSaving(true); setSaveError('');
    try {
      const spec = formToSpec(form);
      const updated = await updateTemplateSpec(template.id, spec);
      onStatusChange(updated);
      setEditing(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleReextract = async (selectedMainFile?: string) => {
    if (!template) return;
    setReextracting(true);
    setError('');
    setCandidates([]);
    const requestedMainFile = selectedMainFile ?? (newMainFile.trim() || undefined);
    try {
      const result = await retryTemplate(template.id, requestedMainFile);
      setForm(specToForm(result.format_spec_draft));
      setEditing(false);
      setMainFile(result.main_file ?? requestedMainFile ?? template.main_file ?? '');
      setShowChangeMainFile(false);
      onStatusChange({
        ...template!,
        status: 'ready',
        main_file: result.main_file ?? requestedMainFile ?? template.main_file,
        spec_override: result.format_spec_draft,
        detected_bib_style: result.detected_bib_style,
        detected_bib_style_confidence: result.detected_bib_style_confidence,
        unresolvable: result.unresolvable,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Re-extraction failed';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.candidates?.length) {
          setCandidates(parsed.candidates);
          setError(parsed.message ?? 'Multiple main file candidates found — pick one below.');
          return;
        }
      } catch { /* not JSON */ }
      setError(msg);
      onStatusChange({ ...template!, status: 'failed' });
    } finally {
      setReextracting(false);
    }
  };

  const loadMainFileCandidates = async () => {
    if (!template) return;
    setLoadingCandidates(true);
    setError('');
    try {
      const result = await getTemplateMainFileCandidates(template.id);
      setCandidates(result);
      if (!newMainFile.trim() && result.length === 1) {
        setNewMainFile(result[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load main file candidates');
    } finally {
      setLoadingCandidates(false);
    }
  };

  const handleCopy = async () => {
    if (!template || !copyName.trim()) return;
    setCopying(true); setCopyError('');
    try {
      const result = await copyTemplate(template.id, {
        name: copyName.trim(),
        main_file: copyMainFile.trim() || undefined,
        lab_id: labId,
      });
      setShowCopy(false); setCopyName(''); setCopyMainFile('');
      onCreated(result);
    } catch (err) {
      setCopyError(err instanceof Error ? err.message : 'Copy failed');
    } finally {
      setCopying(false);
    }
  };

  const handleSaveBibStyles = async () => {
    if (!template) return;
    setSavingBibStyles(true); setBibStylesError('');
    try {
      const styles = bibStylesInput.split(',').map(s => s.trim()).filter(Boolean);
      const updated = await updateTemplateBibStyles(template.id, styles);
      onStatusChange({ ...template, accepted_bib_styles: updated.accepted_bib_styles });
      setEditingBibStyles(false);
    } catch (err) {
      setBibStylesError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingBibStyles(false);
    }
  };

  if (!template) return null;

  const badge = STATUS_BADGE[template.status];
  const projectUrl = overleafProjectUrl(template.git_url);
  const spec = template.spec_override;
  const canEdit = !template.is_system && template.status === 'ready';

  return (
    <div className="fixed inset-0 z-40 flex justify-end" onClick={onClose}>
      <div
        className="relative h-full w-full max-w-lg overflow-y-auto shadow-2xl"
        style={{ backgroundColor: theme.surface, borderLeft: `1px solid ${theme.border}` }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between px-6 py-5"
          style={{ backgroundColor: theme.surface, borderBottom: `1px solid ${theme.border}` }}>
          <div className="flex-1 min-w-0 pr-4">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badge.colors}`}>{badge.label}</span>
              {template.is_system && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">System</span>
              )}
            </div>
            <h2 className="text-lg font-semibold truncate" style={{ color: theme.text }}>{template.name}</h2>
            <a href={projectUrl} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-1 text-xs mt-1 hover:underline" style={{ color: theme.primary }}>
              <ExternalLink size={11} /> Open in Overleaf
            </a>
          </div>
          <button onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors shrink-0"
            style={{ color: theme.muted }}>
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5">

          {/* Meta */}
          <SectionTitle theme={theme}>Details</SectionTitle>
          <FieldRow label="Git URL" value={template.git_url} theme={theme} />
          <FieldRow label="Main file" value={template.main_file} theme={theme} />
          <FieldRow label="Registered" value={new Date(template.created_at).toLocaleString()} theme={theme} />

          {/* Change main file */}
          {canEdit && (
            <button
              onClick={() => {
                const next = !showChangeMainFile;
                setShowChangeMainFile(next);
                if (next) loadMainFileCandidates();
              }}
              className="flex items-center gap-1.5 mt-3 text-xs transition-colors hover:underline"
              style={{ color: theme.muted }}
            >
              {showChangeMainFile ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              Change main file &amp; re-extract
            </button>
          )}
          {showChangeMainFile && (
            <div className="mt-2 space-y-2">
              <div className="flex gap-2">
                <input
                  value={newMainFile}
                  onChange={(e) => setNewMainFile(e.target.value)}
                  placeholder={template.main_file ?? 'main.tex'}
                  className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-mono focus:outline-none"
                  style={inp(theme)}
                />
                <button
                  onClick={() => handleReextract()}
                  disabled={reextracting}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all hover:opacity-80 disabled:opacity-40 flex items-center gap-1.5"
                  style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}
                >
                  <RefreshCw size={11} className={reextracting ? 'animate-spin' : ''} />
                  {reextracting ? 'Extracting…' : 'Re-extract'}
                </button>
              </div>
              {loadingCandidates && (
                <div className="flex items-center gap-2 text-xs" style={{ color: theme.muted }}>
                  <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  <span>Detecting main `.tex` candidates…</span>
                </div>
              )}
              {candidates.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium" style={{ color: theme.muted }}>
                    Detected main `.tex` candidates:
                  </p>
                  {candidates.map((candidate) => (
                    <button
                      key={candidate}
                      type="button"
                      onClick={() => {
                        setNewMainFile(candidate);
                        setMainFile(candidate);
                        handleReextract(candidate);
                      }}
                      disabled={reextracting}
                      className="w-full text-left px-3 py-2 rounded-xl border text-xs font-mono transition-all hover:opacity-80 disabled:opacity-40"
                      style={{
                        borderColor: mainFile === candidate ? theme.primary : theme.border,
                        backgroundColor: mainFile === candidate ? theme.chipBgHost : 'transparent',
                        color: mainFile === candidate ? theme.primary : theme.text,
                      }}
                    >
                      {candidate}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Duplicate template */}
          <button
            onClick={() => setShowCopy(v => !v)}
            className="flex items-center gap-1.5 mt-3 text-xs transition-colors hover:underline"
            style={{ color: theme.muted }}
          >
            {showCopy ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            Duplicate as new template
          </button>
          {showCopy && (
            <div className="mt-2 space-y-2">
              <input
                value={copyName}
                onChange={(e) => setCopyName(e.target.value)}
                placeholder="Name"
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
                style={inp(theme)}
              />
              <div className="flex gap-2">
                <input
                  value={copyMainFile}
                  onChange={(e) => setCopyMainFile(e.target.value)}
                  placeholder={`Main file override (default: ${template.main_file ?? 'auto'})`}
                  className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-mono focus:outline-none"
                  style={inp(theme)}
                />
                <button
                  onClick={handleCopy}
                  disabled={copying || !copyName.trim()}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all hover:opacity-80 disabled:opacity-40 flex items-center gap-1.5 shrink-0"
                  style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}
                >
                  <Copy size={11} />
                  {copying ? 'Duplicating…' : 'Duplicate'}
                </button>
              </div>
              {copyError && <p className="text-xs" style={{ color: theme.danger ?? '#ef4444' }}>{copyError}</p>}
            </div>
          )}

          {/* Pending / failed state */}
          {template.status !== 'ready' && (
            <div className="mt-6 rounded-xl p-4 text-center" style={{ backgroundColor: theme.innerBg }}>
              {template.status === 'pending' && (
                <>
                  <p className="text-sm mb-3" style={{ color: theme.muted }}>This template hasn't been parsed yet.</p>
                  <button onClick={() => loadExtract(template.id)} disabled={loading}
                    className="flex items-center gap-2 mx-auto px-4 py-2 rounded-xl text-sm font-semibold transition-all hover:opacity-80 disabled:opacity-40"
                    style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}>
                    <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                    {loading ? 'Parsing…' : 'Parse now'}
                  </button>
                </>
              )}
              {template.status === 'failed' && (
                <>
                  <p className="text-sm mb-1" style={{ color: theme.danger ?? '#ef4444' }}>Parsing failed.</p>
                  {error && <p className="text-xs mb-3" style={{ color: theme.muted }}>{error}</p>}
                  {candidates.length > 0 ? (
                    <div className="text-left space-y-2 mt-2">
                      <p className="text-xs font-medium mb-1" style={{ color: theme.muted }}>Select the main .tex file:</p>
                      {candidates.map((c) => (
                        <button key={c} onClick={() => { setMainFile(c); loadExtract(template.id, c); }} disabled={loading}
                          className="w-full text-left px-3 py-2 rounded-xl border text-xs font-mono transition-all hover:opacity-80 disabled:opacity-40"
                          style={{
                            borderColor: mainFile === c ? theme.primary : theme.border,
                            backgroundColor: mainFile === c ? theme.chipBgHost : 'transparent',
                            color: mainFile === c ? theme.primary : theme.text,
                          }}>
                          {c}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button onClick={() => loadExtract(template.id)} disabled={loading}
                      className="flex items-center gap-2 mx-auto px-4 py-2 rounded-xl text-sm font-semibold transition-all hover:opacity-80 disabled:opacity-40"
                      style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}>
                      <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                      {loading ? 'Retrying…' : 'Retry'}
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* Loading */}
          {template.status === 'ready' && loading && !spec && (
            <div className="flex items-center gap-2 mt-6" style={{ color: theme.muted }}>
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
              <span className="text-sm">Loading spec…</span>
            </div>
          )}

          {/* Spec — view or edit */}
          {template.status === 'ready' && spec && (
            <>
              <div className="flex items-center justify-between mt-6 mb-1">
                <div className="flex items-center gap-2">
                  <FileText size={12} style={{ color: theme.primary }} />
                  <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: theme.muted }}>Format Spec</h4>
                </div>
                {canEdit && !editing && (
                  <button onClick={() => setEditing(true)}
                    className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                    style={{ color: theme.primary }}>
                    <Pencil size={11} /> Edit
                  </button>
                )}
                {editing && (
                  <div className="flex gap-2">
                    <button onClick={() => { setEditing(false); setSaveError(''); setForm(specToForm(spec)); }}
                      className="text-xs px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
                      style={{ color: theme.muted }}>
                      Cancel
                    </button>
                    <button onClick={handleSave} disabled={saving}
                      className="flex items-center gap-1 text-xs px-3 py-1 rounded-lg font-semibold transition-all hover:opacity-80 disabled:opacity-40"
                      style={{ backgroundColor: theme.primary, color: 'white' }}>
                      <Check size={11} />{saving ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                )}
              </div>
              {saveError && <p className="text-xs mb-2" style={{ color: theme.danger ?? '#ef4444' }}>{saveError}</p>}

              {!editing ? (
                <>
                  {template.main_file && (
                    <FieldRow label="Main file" value={template.main_file} theme={theme} />
                  )}
                  <FieldRow label="Document class" value={spec.required_document_class} theme={theme} />
                  <FieldRow label="Required class options" value={spec.required_class_options} theme={theme} />
                  <FieldRow label="Forbidden class options" value={spec.forbidden_class_options} theme={theme} />
                  <FieldRow label="Allowed class options" value={spec.allowed_class_options} theme={theme} />
                  <FieldRow label="Required packages" value={spec.required_packages} theme={theme} />
                  <FieldRow label="Forbidden packages" value={spec.forbidden_packages} theme={theme} />
                  <FieldRow label="Font size (pt)" value={spec.required_font_size_pt} theme={theme} />
                  <FieldRow label="Column count" value={spec.required_column_count} theme={theme} />
                  <FieldRow label="Paper size" value={spec.required_paper_size} theme={theme} />
                  <FieldRow label="Max pages" value={spec.max_pages} theme={theme} />
                  <FieldRow label="Max words" value={spec.max_words} theme={theme} />
                  <FieldRow label="Min abstract words" value={spec.min_abstract_words} theme={theme} />
                  <FieldRow label="Max abstract words" value={spec.max_abstract_words} theme={theme} />
                  <FieldRow label="Required sections" value={spec.required_sections} theme={theme} />
                  <FieldRow label="Section order" value={spec.section_order} theme={theme} />
                </>
              ) : null}

              {editing && (
                <div className="space-y-3 mt-2">
                  <div><EditLabel theme={theme}>Document class</EditLabel>
                    <input value={form.docClass} onChange={(e) => setForm(f => ({ ...f, docClass: e.target.value }))}
                      placeholder="article, IEEEtran…" className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono focus:outline-none" style={inp(theme)} /></div>
                  <div><EditLabel theme={theme}>Required class options</EditLabel>
                    <TagInput value={form.reqClassOpts} onChange={(v) => setForm(f => ({ ...f, reqClassOpts: v }))} theme={theme} placeholder="twocolumn, 10pt…" /></div>
                  <div><EditLabel theme={theme}>Forbidden class options</EditLabel>
                    <TagInput value={form.forbClassOpts} onChange={(v) => setForm(f => ({ ...f, forbClassOpts: v }))} theme={theme} /></div>
                  <div><EditLabel theme={theme}>Allowed class options</EditLabel>
                    <TagInput value={form.allowedClassOpts} onChange={(v) => setForm(f => ({ ...f, allowedClassOpts: v }))} theme={theme} /></div>
                  <div><EditLabel theme={theme}>Required packages</EditLabel>
                    <TagInput value={form.reqPackages} onChange={(v) => setForm(f => ({ ...f, reqPackages: v }))} theme={theme} placeholder="graphicx, amsmath…" /></div>
                  <div><EditLabel theme={theme}>Forbidden packages</EditLabel>
                    <TagInput value={form.forbPackages} onChange={(v) => setForm(f => ({ ...f, forbPackages: v }))} theme={theme} /></div>
                  <div className="grid grid-cols-3 gap-2">
                    <div><EditLabel theme={theme}>Font size (pt)</EditLabel>
                      <NumInput value={form.fontSize} onChange={(v) => setForm(f => ({ ...f, fontSize: v }))} theme={theme} placeholder="10" /></div>
                    <div><EditLabel theme={theme}>Columns</EditLabel>
                      <NumInput value={form.columnCount} onChange={(v) => setForm(f => ({ ...f, columnCount: v }))} theme={theme} placeholder="2" /></div>
                    <div><EditLabel theme={theme}>Paper size</EditLabel>
                      <input value={form.paperSize} onChange={(e) => setForm(f => ({ ...f, paperSize: e.target.value }))}
                        placeholder="letter" className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none" style={inp(theme)} /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><EditLabel theme={theme}>Max pages</EditLabel>
                      <NumInput value={form.maxPages} onChange={(v) => setForm(f => ({ ...f, maxPages: v }))} theme={theme} placeholder="8" /></div>
                    <div><EditLabel theme={theme}>Max words</EditLabel>
                      <NumInput value={form.maxWords} onChange={(v) => setForm(f => ({ ...f, maxWords: v }))} theme={theme} placeholder="10000" /></div>
                    <div><EditLabel theme={theme}>Min abstract words</EditLabel>
                      <NumInput value={form.minAbstractWords} onChange={(v) => setForm(f => ({ ...f, minAbstractWords: v }))} theme={theme} placeholder="0" /></div>
                    <div><EditLabel theme={theme}>Max abstract words</EditLabel>
                      <NumInput value={form.maxAbstractWords} onChange={(v) => setForm(f => ({ ...f, maxAbstractWords: v }))} theme={theme} placeholder="250" /></div>
                  </div>
                  <div><EditLabel theme={theme}>Required sections</EditLabel>
                    <TagInput value={form.reqSections} onChange={(v) => setForm(f => ({ ...f, reqSections: v }))} theme={theme} placeholder="Abstract, Introduction…" /></div>
                  <div><EditLabel theme={theme}>Section order</EditLabel>
                    <TagInput value={form.sectionOrder} onChange={(v) => setForm(f => ({ ...f, sectionOrder: v }))} theme={theme} placeholder="Abstract, Introduction…" /></div>
                </div>
              )}

              {/* Bibliography — detected + editable accepted styles */}
              <SectionTitle theme={theme}>Bibliography</SectionTitle>
              {template.detected_bib_style && (
                <FieldRow label="Detected style"
                  value={`${template.detected_bib_style}${template.detected_bib_style_confidence !== undefined ? ` (${Math.round(template.detected_bib_style_confidence * 100)}%)` : ''}`}
                  theme={theme} />
              )}
              <div className="mt-2">
                <div className="flex items-center justify-between mb-1">
                  <EditLabel theme={theme}>Accepted bib styles</EditLabel>
                  {canEdit && !editingBibStyles && (
                    <button onClick={() => setEditingBibStyles(true)}
                      className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-lg transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                      style={{ color: theme.primary }}>
                      <Pencil size={10} /> Edit
                    </button>
                  )}
                </div>
                {!editingBibStyles ? (
                  template.accepted_bib_styles?.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {template.accepted_bib_styles.map(s => (
                        <span key={s} className="text-[10px] font-mono px-2 py-0.5 rounded-full border"
                          style={{ borderColor: theme.border, color: theme.primary, backgroundColor: theme.chipBgHost }}>
                          {s}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs" style={{ color: theme.muted, opacity: 0.4 }}>— not set</p>
                  )
                ) : (
                  <div className="space-y-1.5">
                    <input
                      value={bibStylesInput}
                      onChange={(e) => setBibStylesInput(e.target.value)}
                      placeholder="ieee, apalike, natbib…"
                      className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
                      style={inp(theme)}
                    />
                    <p className="text-[11px]" style={{ color: theme.muted }}>Comma-separated .bib style names</p>
                    {bibStylesError && <p className="text-[11px]" style={{ color: theme.danger ?? '#ef4444' }}>{bibStylesError}</p>}
                    <div className="flex gap-2">
                      <button onClick={() => { setEditingBibStyles(false); setBibStylesInput(template.accepted_bib_styles?.join(', ') ?? ''); setBibStylesError(''); }}
                        className="text-xs px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
                        style={{ color: theme.muted }}>
                        Cancel
                      </button>
                      <button onClick={handleSaveBibStyles} disabled={savingBibStyles}
                        className="flex items-center gap-1 text-xs px-3 py-1 rounded-lg font-semibold transition-all hover:opacity-80 disabled:opacity-40"
                        style={{ backgroundColor: theme.primary, color: 'white' }}>
                        <Check size={10} />{savingBibStyles ? 'Saving…' : 'Save'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
              {(spec.llm_inferred?.length || spec.llm_notes) && (
                <>
                  <SectionTitle theme={theme}>LLM Notes</SectionTitle>
                  {spec.llm_inferred?.length ? (
                    <FieldRow label="LLM-inferred fields" value={spec.llm_inferred} theme={theme} />
                  ) : null}
                  {spec.llm_notes ? (
                    <p className="text-xs mt-1" style={{ color: theme.muted }}>{spec.llm_notes}</p>
                  ) : null}
                </>
              )}

              {template.unresolvable?.length ? (
                <>
                  <SectionTitle theme={theme}>Unresolvable Fields</SectionTitle>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {template.unresolvable.map((f) => (
                      <span key={f} className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">{f}</span>
                    ))}
                  </div>
                </>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
