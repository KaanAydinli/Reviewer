'use client';

import { useState } from 'react';
import { createPaper, type Paper } from '@/lib/papers';
import { acceptOverleafInvite } from '@/lib/api';

type Props = {
  open: boolean;
  labId: string;
  onClose: () => void;
  onCreated: (paper: Paper) => void;
};

export function NewPaperDialog({ open, labId, onClose, onCreated }: Props) {
  const [url, setUrl] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const submit = async () => {
    setError(null);
    const trimmedUrl = url.trim();
    const trimmedInvite = inviteUrl.trim();
    if (!trimmedUrl) { setError('Overleaf URL is required'); return; }
    if (!trimmedUrl.includes('overleaf.com/project/')) {
      setError('Please enter a valid Overleaf project URL (overleaf.com/project/...)');
      return;
    }
    if (!trimmedInvite) { setError('Invite URL is required'); return; }
    if (!trimmedInvite.includes('overleaf.com')) {
      setError('Please enter a valid Overleaf invite URL');
      return;
    }
    setSubmitting(true);
    try {
      const [paper] = await Promise.all([
        createPaper(trimmedUrl, trimmedInvite, labId),
        acceptOverleafInvite(trimmedInvite).catch(() => null),
      ]);
      onCreated(paper);
      setUrl('');
      setInviteUrl('');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create paper');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
              New paper
            </h2>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
              Paste an Overleaf project URL. We&apos;ll scrape the title and match authors against your lab.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <label className="mt-5 block text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
          Overleaf URL
        </label>
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.overleaf.com/project/..."
          autoFocus
          className="mt-1.5 w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />

        <label className="mt-4 block text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
          Invite URL
        </label>
        <input
          type="url"
          value={inviteUrl}
          onChange={(e) => setInviteUrl(e.target.value)}
          placeholder="https://www.overleaf.com/read/..."
          className="mt-1.5 w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />

        {error && (
          <p className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-neutral-200 dark:border-neutral-700 px-3 py-1.5 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={submitting}
            className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white shadow-sm transition hover:opacity-90 disabled:opacity-60"
          >
            {submitting ? 'Creating…' : 'Create paper'}
          </button>
        </div>
      </div>
    </div>
  );
}
