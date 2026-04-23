'use client';

import { useState } from 'react';
import { createTemplate } from '@/lib/api';
import type { TemplateOut } from '@/lib/api';

type Props = {
  open: boolean;
  theme: any;
  onClose: () => void;
  onCreated: (t: TemplateOut) => void;
};

const toSlug = (v: string) => v.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

const parseOverleafProjectId = (url: string): string | null => {
  const match = url.match(/overleaf\.com\/project\/([a-f0-9]+)/i);
  return match ? match[1] : null;
};

export function CreateTemplateModal({ open, theme, onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [overleafUrl, setOverleafUrl] = useState('');
  const [isSystem, setIsSystem] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const projectId = parseOverleafProjectId(overleafUrl);

  const handleSubmit = async () => {
    if (!name.trim() || !overleafUrl.trim()) {
      setError('Name and Overleaf URL are required.');
      return;
    }
    if (!projectId) {
      setError('Could not find a project ID in that URL. Make sure it looks like overleaf.com/project/...');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await createTemplate({
        name: name.trim(),
        slug: toSlug(name.trim()),
        git_url: `https://git.overleaf.com/${projectId}`,
        is_system: isSystem,
      });
      onCreated(result);
      setName(''); setOverleafUrl(''); setIsSystem(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register template');
    } finally {
      setLoading(false);
    }
  };

  const inp = { borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div
        className="w-full max-w-md rounded-2xl border p-6 space-y-5 shadow-xl"
        style={{ borderColor: theme.border, backgroundColor: theme.surface, color: theme.text }}
      >
        <div>
          <h2 className="text-lg font-semibold">Register Template</h2>
          <p className="text-xs mt-1" style={{ color: theme.muted }}>
            Paste your Overleaf project URL — we'll handle the rest.
          </p>
          <div className="mt-3 p-3 rounded-xl text-xs leading-relaxed" style={{ backgroundColor: theme.innerBg, color: theme.muted }}>
            Before clicking Configure, invite{' '}
            <span className="font-mono font-semibold select-all" style={{ color: theme.text }}>
              checker@example.com
            </span>{' '}
            as a collaborator on your Overleaf project so we can access it.
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)}
              placeholder="NeurIPS 2025" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={inp} />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>Overleaf Project URL</label>
            <input value={overleafUrl} onChange={(e) => setOverleafUrl(e.target.value)}
              placeholder="https://www.overleaf.com/project/abc123..." className="w-full rounded-xl border px-3 py-2 text-sm font-mono focus:outline-none" style={inp} />
            {overleafUrl && (
              <p className="text-[11px] mt-1.5 font-mono" style={{ color: projectId ? '#22c55e' : theme.danger }}>
                {projectId ? `✓ git.overleaf.com/${projectId}` : '✗ No project ID found in URL'}
              </p>
            )}
          </div>
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input type="checkbox" checked={isSystem} onChange={(e) => setIsSystem(e.target.checked)} className="rounded" />
            <span className="text-sm" style={{ color: theme.muted }}>Mark as system template</span>
          </label>
        </div>

        {error && <p className="text-xs" style={{ color: theme.danger }}>{error}</p>}

        <div className="flex gap-3 pt-1">
          <button type="button" onClick={onClose}
            className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5"
            style={{ color: theme.muted }}>
            Cancel
          </button>
          <button type="button" onClick={handleSubmit} disabled={loading}
            className="flex-[2] rounded-xl px-4 py-2.5 text-sm font-bold transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
            style={{ backgroundColor: theme.primary, color: 'white' }}>
            {loading ? 'Registering…' : 'Register Template'}
          </button>
        </div>
      </div>
    </div>
  );
}
