'use client';

import { useState } from 'react';
import { createVenue } from '@/lib/api';
import type { VenueDetailOut } from '@/lib/api';

type Props = {
  open: boolean;
  theme: any;
  onClose: () => void;
  onCreated: (v: VenueDetailOut) => void;
};

const toSlug = (v: string) => v.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

export function CreateVenueModal({ open, theme, onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [maxPages, setMaxPages] = useState('');
  const [maxWords, setMaxWords] = useState('');
  const [docClass, setDocClass] = useState('');
  const [citationOrdering, setCitationOrdering] = useState('NONE');
  const [verifyCrossref, setVerifyCrossref] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleNameChange = (v: string) => {
    setName(v);
    if (!slug || slug === toSlug(name)) setSlug(toSlug(v));
  };

  const handleSubmit = async () => {
    if (!name.trim() || !slug.trim()) {
      setError('Name and slug are required.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await createVenue({
        name: name.trim(),
        slug: slug.trim(),
        description: description.trim() || undefined,
        format_spec: {
          required_document_class: docClass.trim() || undefined,
          max_pages: maxPages ? Number(maxPages) : undefined,
          max_words: maxWords ? Number(maxWords) : undefined,
        },
        reference_spec: {
          citation_ordering: citationOrdering,
          verify_via_crossref: verifyCrossref,
        },
      });
      onCreated(result);
      setName(''); setSlug(''); setDescription(''); setMaxPages(''); setMaxWords(''); setDocClass('');
      setCitationOrdering('NONE'); setVerifyCrossref(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create venue');
    } finally {
      setLoading(false);
    }
  };

  const input = { borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text };
  const label = "text-xs font-medium mb-1 block";

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div
        className="w-full max-w-lg rounded-2xl border p-6 shadow-xl overflow-y-auto max-h-[90vh]"
        style={{ borderColor: theme.border, backgroundColor: theme.surface, color: theme.text }}
      >
        <div className="mb-5">
          <h2 className="text-lg font-semibold">Create Venue</h2>
          <p className="text-xs mt-1" style={{ color: theme.muted }}>
            You can edit format and reference specs in detail after creation.
          </p>
        </div>

        <div className="space-y-4">
          {/* Basic info */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label} style={{ color: theme.muted }}>Name</label>
              <input value={name} onChange={(e) => handleNameChange(e.target.value)}
                placeholder="ICML 2025" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={input} />
            </div>
            <div>
              <label className={label} style={{ color: theme.muted }}>Slug</label>
              <input value={slug} onChange={(e) => setSlug(toSlug(e.target.value))}
                placeholder="icml-2025" className="w-full rounded-xl border px-3 py-2 text-sm font-mono focus:outline-none" style={input} />
            </div>
          </div>

          <div>
            <label className={label} style={{ color: theme.muted }}>Description (optional)</label>
            <input value={description} onChange={(e) => setDescription(e.target.value)}
              placeholder="International Conference on Machine Learning" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={input} />
          </div>

          {/* Divider */}
          <div className="pt-1">
            <p className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: theme.muted }}>Format Spec</p>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={label} style={{ color: theme.muted }}>Document class</label>
                <input value={docClass} onChange={(e) => setDocClass(e.target.value)}
                  placeholder="article" className="w-full rounded-xl border px-3 py-2 text-sm font-mono focus:outline-none" style={input} />
              </div>
              <div>
                <label className={label} style={{ color: theme.muted }}>Max pages</label>
                <input type="number" value={maxPages} onChange={(e) => setMaxPages(e.target.value)}
                  placeholder="8" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={input} />
              </div>
              <div>
                <label className={label} style={{ color: theme.muted }}>Max words</label>
                <input type="number" value={maxWords} onChange={(e) => setMaxWords(e.target.value)}
                  placeholder="10000" className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={input} />
              </div>
            </div>
          </div>

          {/* Reference spec */}
          <div className="pt-1">
            <p className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: theme.muted }}>Reference Spec</p>
            <div className="grid grid-cols-2 gap-3 items-end">
              <div>
                <label className={label} style={{ color: theme.muted }}>Citation ordering</label>
                <select value={citationOrdering} onChange={(e) => setCitationOrdering(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none" style={input}>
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
          </div>
        </div>

        {error && <p className="text-xs mt-4" style={{ color: theme.danger }}>{error}</p>}

        <div className="flex gap-3 mt-6">
          <button type="button" onClick={onClose}
            className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5"
            style={{ color: theme.muted }}>
            Cancel
          </button>
          <button type="button" onClick={handleSubmit} disabled={loading}
            className="flex-[2] rounded-xl px-4 py-2.5 text-sm font-bold transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
            style={{ backgroundColor: theme.primary, color: 'white' }}>
            {loading ? 'Creating...' : 'Create Venue'}
          </button>
        </div>
      </div>
    </div>
  );
}
