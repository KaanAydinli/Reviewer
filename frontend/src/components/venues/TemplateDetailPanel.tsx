'use client';

import { useEffect, useState } from 'react';
import { X, ExternalLink, FileText, RefreshCw } from 'lucide-react';
import { retryTemplate } from '@/lib/api';
import type { TemplateOut, TemplateExtractOut } from '@/lib/api';

type Props = {
  template: TemplateOut | null;
  onClose: () => void;
  onStatusChange: (updated: TemplateOut) => void;
  theme: any;
};

const STATUS_BADGE: Record<TemplateOut['status'], { label: string; colors: string }> = {
  ready:   { label: 'Ready',   colors: 'bg-green-100 text-green-700' },
  pending: { label: 'Pending', colors: 'bg-amber-100 text-amber-700' },
  failed:  { label: 'Failed',  colors: 'bg-red-100 text-red-600' },
};

function FieldRow({ label, value, theme }: { label: string; value: React.ReactNode; theme: any }) {
  const empty = value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
  return (
    <div className="flex justify-between items-start gap-4 py-2 border-b" style={{ borderColor: theme.border }}>
      <span className="text-xs font-medium shrink-0 w-48" style={{ color: theme.muted }}>{label}</span>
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

function overleafProjectUrl(gitUrl: string): string {
  const match = gitUrl.match(/git\.overleaf\.com\/([a-f0-9]+)/i);
  return match ? `https://www.overleaf.com/project/${match[1]}` : gitUrl;
}

export function TemplateDetailPanel({ template, onClose, onStatusChange, theme }: Props) {
  const [extract, setExtract] = useState<TemplateExtractOut | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [candidates, setCandidates] = useState<string[]>([]);
  const [mainFile, setMainFile] = useState('');

  useEffect(() => {
    if (!template) { setExtract(null); setError(''); setCandidates([]); setMainFile(''); return; }
    if (template.status === 'ready') loadExtract(template.id);
    else { setExtract(null); setError(''); setCandidates([]); }
    if (template.main_file) setMainFile(template.main_file);
  }, [template?.id]);

  const loadExtract = async (id: number, selectedMainFile?: string) => {
    setLoading(true); setError(''); setCandidates([]);
    try {
      const result = await retryTemplate(id, selectedMainFile || mainFile || undefined);
      setExtract(result);
      onStatusChange({ ...template!, status: 'ready' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load spec';
      // detect candidates error (409 with JSON detail)
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.candidates?.length) {
          setCandidates(parsed.candidates);
          setError(parsed.message ?? 'Multiple main file candidates found — pick one below.');
          onStatusChange({ ...template!, status: 'failed' });
          return;
        }
      } catch { /* not JSON, fall through */ }
      setError(msg);
      onStatusChange({ ...template!, status: 'failed' });
    } finally {
      setLoading(false);
    }
  };

  if (!template) return null;

  const badge = STATUS_BADGE[template.status];
  const projectUrl = overleafProjectUrl(template.git_url);
  const spec = extract?.format_spec_draft;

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
            <div className="flex items-center gap-2 mb-1">
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badge.colors}`}>
                {badge.label}
              </span>
              {template.is_system && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
                  System
                </span>
              )}
            </div>
            <h2 className="text-lg font-semibold truncate" style={{ color: theme.text }}>{template.name}</h2>
            <a
              href={projectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-xs mt-1 hover:underline"
              style={{ color: theme.primary }}
            >
              <ExternalLink size={11} />
              Open in Overleaf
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
          <FieldRow label="Invite URL" value={template.invite_url} theme={theme} />
          <FieldRow label="Registered" value={new Date(template.created_at).toLocaleString()} theme={theme} />

          {/* Pending / failed state */}
          {template.status !== 'ready' && (
            <div className="mt-6 rounded-xl p-4 text-center" style={{ backgroundColor: theme.innerBg }}>
              {template.status === 'pending' && (
                <>
                  <p className="text-sm mb-3" style={{ color: theme.muted }}>
                    This template hasn't been parsed yet.
                  </p>
                  <button
                    onClick={() => loadExtract(template.id)}
                    disabled={loading}
                    className="flex items-center gap-2 mx-auto px-4 py-2 rounded-xl text-sm font-semibold transition-all hover:opacity-80 disabled:opacity-40"
                    style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}
                  >
                    <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                    {loading ? 'Parsing…' : 'Parse now'}
                  </button>
                </>
              )}
              {template.status === 'failed' && (
                <>
                  <p className="text-sm mb-1" style={{ color: theme.danger ?? '#ef4444' }}>
                    Parsing failed.
                  </p>
                  {error && <p className="text-xs mb-3" style={{ color: theme.muted }}>{error}</p>}

                  {candidates.length > 0 ? (
                    <div className="text-left space-y-2 mt-2">
                      <p className="text-xs font-medium mb-1" style={{ color: theme.muted }}>Select the main .tex file:</p>
                      {candidates.map((c) => (
                        <button
                          key={c}
                          onClick={() => { setMainFile(c); loadExtract(template.id, c); }}
                          disabled={loading}
                          className="w-full text-left px-3 py-2 rounded-xl border text-xs font-mono transition-all hover:opacity-80 disabled:opacity-40"
                          style={{
                            borderColor: mainFile === c ? theme.primary : theme.border,
                            backgroundColor: mainFile === c ? theme.chipBgHost : 'transparent',
                            color: mainFile === c ? theme.primary : theme.text,
                          }}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button
                      onClick={() => loadExtract(template.id)}
                      disabled={loading}
                      className="flex items-center gap-2 mx-auto px-4 py-2 rounded-xl text-sm font-semibold transition-all hover:opacity-80 disabled:opacity-40"
                      style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}
                    >
                      <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                      {loading ? 'Retrying…' : 'Retry'}
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* Loading spec */}
          {template.status === 'ready' && loading && (
            <div className="flex items-center gap-2 mt-6" style={{ color: theme.muted }}>
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
              <span className="text-sm">Loading spec…</span>
            </div>
          )}

          {/* Format spec */}
          {spec && (
            <>
              <SectionTitle theme={theme}>Document &amp; Class</SectionTitle>
              <FieldRow label="Document class" value={spec.required_document_class} theme={theme} />
              <FieldRow label="Required class options" value={spec.required_class_options} theme={theme} />
              <FieldRow label="Forbidden class options" value={spec.forbidden_class_options} theme={theme} />
              <FieldRow label="Required packages" value={spec.required_packages} theme={theme} />
              <FieldRow label="Forbidden packages" value={spec.forbidden_packages} theme={theme} />

              <SectionTitle theme={theme}>Layout</SectionTitle>
              <FieldRow label="Font size (pt)" value={spec.required_font_size_pt} theme={theme} />
              <FieldRow label="Column count" value={spec.required_column_count} theme={theme} />
              <FieldRow label="Paper size" value={spec.required_paper_size} theme={theme} />

              <SectionTitle theme={theme}>Content Limits</SectionTitle>
              <FieldRow label="Max pages" value={spec.max_pages} theme={theme} />
              <FieldRow label="Max words" value={spec.max_words} theme={theme} />
              <FieldRow label="Required sections" value={spec.required_sections} theme={theme} />
              <FieldRow label="Section order" value={spec.section_order} theme={theme} />

              {extract.detected_bib_style && (
                <>
                  <SectionTitle theme={theme}>Bibliography</SectionTitle>
                  <FieldRow
                    label="Detected style"
                    value={`${extract.detected_bib_style}${extract.detected_bib_style_confidence !== undefined ? ` (${Math.round(extract.detected_bib_style_confidence * 100)}% confidence)` : ''}`}
                    theme={theme}
                  />
                </>
              )}

              {extract.unresolvable?.length > 0 && (
                <>
                  <SectionTitle theme={theme}>Unresolvable Fields</SectionTitle>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {extract.unresolvable.map((f) => (
                      <span key={f} className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">{f}</span>
                    ))}
                  </div>
                </>
              )}

              {spec.llm_notes?.length && (
                <>
                  <SectionTitle theme={theme}>LLM Notes</SectionTitle>
                  <ul className="space-y-1 mt-1">
                    {spec.llm_notes.map((n, i) => (
                      <li key={i} className="text-xs" style={{ color: theme.muted }}>{n}</li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
