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

export function CreateTemplateModal({ open, theme, onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [gitUrl, setGitUrl] = useState('');
  const [isSystem, setIsSystem] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleNameChange = (v: string) => {
    setName(v);
    if (!slug || slug === toSlug(name)) setSlug(toSlug(v));
  };

  const handleSubmit = async () => {
    if (!name.trim() || !slug.trim() || !gitUrl.trim()) {
      setError('Name, slug and Git URL are required.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await createTemplate({ name: name.trim(), slug: slug.trim(), git_url: gitUrl.trim(), is_system: isSystem });
      onCreated(result);
      setName(''); setSlug(''); setGitUrl(''); setIsSystem(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create template');
    } finally {
      setLoading(false);
    }
  };

  const input = {
    borderColor: theme.border,
    backgroundColor: theme.innerBg,
    color: theme.text,
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div
        className="w-full max-w-md rounded-2xl border p-6 space-y-5 shadow-xl"
        style={{ borderColor: theme.border, backgroundColor: theme.surface, color: theme.text }}
      >
        <div>
          <h2 className="text-lg font-semibold">Register Template</h2>
          <p className="text-xs mt-1" style={{ color: theme.muted }}>
            Paste an Overleaf Git URL — the spec will be extracted on demand.
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>Name</label>
            <input value={name} onChange={(e) => handleNameChange(e.target.value)}
              placeholder="NeurIPS 2025" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={input} />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>Slug</label>
            <input value={slug} onChange={(e) => setSlug(toSlug(e.target.value))}
              placeholder="neurips-2025" className="w-full rounded-xl border px-3 py-2 text-sm font-mono focus:outline-none" style={input} />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: theme.muted }}>Overleaf Git URL</label>
            <input value={gitUrl} onChange={(e) => setGitUrl(e.target.value)}
              placeholder="https://git.overleaf.com/..." className="w-full rounded-xl border px-3 py-2 text-sm font-mono focus:outline-none" style={input} />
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
            {loading ? 'Registering...' : 'Register Template'}
          </button>
        </div>
      </div>
    </div>
  );
}
