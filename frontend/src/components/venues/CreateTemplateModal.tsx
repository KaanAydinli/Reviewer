'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { extractTemplate, registerTemplate } from '@/lib/api';
import type { TemplateExtractOut } from '@/lib/api';

type Props = {
  open: boolean;
  theme: any;
  labId?: string;
  inline?: boolean;
  onClose: () => void;
  onCreated: (t: TemplateExtractOut) => void;
  onFailed?: () => void;
};


function parseOverleafProjectId(input: string): string | null {
  const trimmed = input.trim();
  // Raw 24-char hex ID
  if (/^[0-9a-f]{24}$/i.test(trimmed)) return trimmed;
  // overleaf.com/project/{id}
  const projectMatch = trimmed.match(/overleaf\.com\/project\/([a-f0-9]{24})/i);
  if (projectMatch) return projectMatch[1];
  // git.overleaf.com/{id}
  const gitMatch = trimmed.match(/git\.overleaf\.com\/([a-f0-9]{24})/i);
  if (gitMatch) return gitMatch[1];
  return null;
}

export function CreateTemplateModal({ open, theme, labId, inline = false, onClose, onCreated, onFailed }: Props) {
  const [name, setName] = useState('');
  const [overleafInput, setOverleafInput] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [isSystem, setIsSystem] = useState(false);
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [candidates, setCandidates] = useState<string[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<string | null>(null);
  const [hoveredCandidate, setHoveredCandidate] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const resetForm = () => {
    setName('');
    setOverleafInput('');
    setInviteUrl('');
    setIsSystem(false);
    setTemplateId(null);
    setCandidates([]);
    setSelectedCandidate(null);
    setError('');
  };

  const handleClose = () => {
    if (loading) return;
    resetForm();
    onClose();
  };

  const handleExtract = async (mainFile: string) => {
    if (!templateId) {
      setError('Missing template ID for extraction.');
      return;
    }

    setSelectedCandidate(mainFile);
    setLoading(true);
    setError('');
    try {
      const result = await extractTemplate(templateId, mainFile);
      onCreated(result);
      resetForm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extract template');
      setSelectedCandidate(null);
      onFailed?.();
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  const projectId = parseOverleafProjectId(overleafInput);

  const handleSubmit = async () => {
    if (!name.trim()) { setError('Name is required.'); return; }
    if (!overleafInput.trim()) { setError('Overleaf URL or project ID is required.'); return; }
    if (!projectId) {
      setError('Could not find a project ID. Paste overleaf.com/project/... or git.overleaf.com/...');
      return;
    }
    if (!inviteUrl.trim()) { setError('Invite link is required.'); return; }

    setLoading(true);
    setError('');
    try {
      const result = await registerTemplate({
        name: name.trim(),
        overleaf_input: overleafInput.trim(),
        invite_url: inviteUrl.trim(),
        is_system: isSystem,
        lab_id: labId,
      });
      onCreated(result);
      resetForm();
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to register template';
      let handledCandidates = false;

      try {
        const parsed = JSON.parse(message);
        if (parsed?.template_id && Array.isArray(parsed?.candidates) && parsed.candidates.length > 0) {
          setTemplateId(parsed.template_id);
          setCandidates(parsed.candidates);
          setError(parsed.message || 'Multiple .tex files found. Select the main file.');
          handledCandidates = true;
        }
      } catch {
        // Fall back to the plain error message below.
      }

      if (!handledCandidates) {
        setError(message);
        onFailed?.();
      }
    } finally {
      setLoading(false);
    }
  };

  const inp = { borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text };

  const content = (
    <div
      className={`w-full ${inline ? 'rounded-xl' : 'max-w-md rounded-2xl'} border p-6 space-y-5 ${inline ? '' : 'shadow-xl'}`}
      style={{ borderColor: theme.border, backgroundColor: theme.surface, color: theme.text }}
    >
      <div>
        <h2 className="text-lg font-semibold">Register Template</h2>
        <p className="text-xs mt-1" style={{ color: theme.muted }}>
          {candidates.length > 0
            ? 'Multiple .tex files were found. Select the main entry file for this template.'
            : "Invite the bot, paste the invite link, and we'll handle the rest."}
        </p>
      </div>

        {candidates.length > 0 ? (
          <div className="space-y-3">
            <div
              className="rounded-2xl border p-3 text-sm"
              style={{ borderColor: theme.border, backgroundColor: theme.innerBg }}
            >
              <p className="font-medium">Select the main `.tex` file</p>
              <p className="mt-1 text-xs" style={{ color: theme.muted }}>
                We already registered this template and cloned the project. Choose the entry file to finish extraction.
              </p>
            </div>
            <div className="space-y-2">
              {candidates.map((candidate) => {
                const isSelected = selectedCandidate === candidate;
                return (
                  <button
                    key={candidate}
                    type="button"
                    onClick={() => handleExtract(candidate)}
                    onMouseEnter={() => setHoveredCandidate(candidate)}
                    onMouseLeave={() => setHoveredCandidate(null)}
                    disabled={loading}
                    className="w-full rounded-xl border px-3 py-2 text-left text-sm font-mono transition-colors disabled:opacity-50 flex items-center justify-between"
                    style={{
                      borderColor: isSelected ? theme.accent : theme.border,
                      backgroundColor: isSelected
                        ? `${theme.accent}15`
                        : hoveredCandidate === candidate
                          ? `${theme.accent}08`
                          : theme.innerBg,
                      color: theme.text,
                    }}
                  >
                    <span>{candidate}</span>
                    {isSelected && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 ml-2" style={{ color: theme.accent }} />}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="space-y-2">
            {candidates.map((candidate) => (
              <button
                key={candidate}
                type="button"
                onClick={() => handleExtract(candidate)}
                disabled={loading}
                className="w-full rounded-xl border px-3 py-2 text-left text-sm font-mono transition-colors hover:bg-black/5 disabled:opacity-50 dark:hover:bg-white/5"
                style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text }}
              >
                {candidate}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>
              Name <span style={{ color: theme.danger }}>*</span>
            </label>
            <input value={name} onChange={(e) => setName(e.target.value)}
              placeholder="NeurIPS 2025" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp} />
          </div>

          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>
              Overleaf URL or project ID <span style={{ color: theme.danger }}>*</span>
            </label>
            <input value={overleafInput} onChange={(e) => setOverleafInput(e.target.value)}
              placeholder="https://www.overleaf.com/project/abc123… or git.overleaf.com/…"
              className="w-full rounded-xl border px-3 py-2 text-sm font-mono focus:outline-none" style={inp} />
            {overleafInput && (
              <p className="text-[11px] mt-1.5 font-mono" style={{ color: projectId ? '#22c55e' : theme.danger }}>
                {projectId ? `✓ project ID: ${projectId}` : '✗ No project ID found'}
              </p>
            )}
          </div>

          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>
              Collaborator invite link <span style={{ color: theme.danger }}>*</span>
            </label>
            <input value={inviteUrl} onChange={(e) => setInviteUrl(e.target.value)}
              placeholder="https://www.overleaf.com/project/.../invite/…"
              className="w-full rounded-xl border px-3 py-2 text-sm font-mono focus:outline-none" style={inp} />
            <p className="text-[11px] mt-1" style={{ color: theme.muted }}>
              Needed to access and parse the template project.
            </p>
          </div>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input type="checkbox" checked={isSystem} onChange={(e) => setIsSystem(e.target.checked)} className="rounded" />
            <span className="text-sm" style={{ color: theme.muted }}>Mark as system template</span>
          </label>
        </div>
      )}

      {error && <p className="text-xs" style={{ color: theme.danger }}>{error}</p>}

      <div className="flex gap-3 pt-1">
        <button type="button" onClick={handleClose}
          className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5"
          style={{ color: theme.muted }}>
          {candidates.length > 0 ? 'Close' : 'Cancel'}
        </button>
        {candidates.length === 0 && (
          <button type="button" onClick={handleSubmit}
            disabled={loading || !name.trim() || !projectId || !inviteUrl.trim()}
            className="flex-[2] rounded-xl px-4 py-2.5 text-sm font-bold transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
            style={{ backgroundColor: theme.primary, color: 'white' }}>
            {loading ? 'Accepting invite & cloning…' : 'Register Template'}
          </button>
        )}
      </div>
    </div>
  );

  if (inline) {
    return <div className="border-t px-0 pt-4" style={{ borderColor: theme.border }}>{content}</div>;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      {content}
    </div>
  );
}
