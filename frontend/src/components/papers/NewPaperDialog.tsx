'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { createPaper, type Paper } from '@/lib/papers';
import { acceptOverleafInvite, getAnalysisPaperMainFileCandidates } from '@/lib/api';

type Props = {
  open: boolean;
  labId: string;
  onClose: () => void;
  onCreated: (paper: Paper) => void;
  onFailed?: (message: string) => void;
};

export function NewPaperDialog({ open, labId, onClose, onCreated, onFailed }: Props) {
  const [url, setUrl] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  if (!open) return null;

  const submit = async () => {
    setError(null);
    if (!url.trim()) {
      setError('Overleaf URL is required');
      return;
    }
    setSubmitting(true);
    try {
      const trimmedUrl = url.trim();
      const trimmedInvite = inviteUrl.trim();
      const [paper] = await Promise.all([
        createPaper(trimmedUrl, trimmedInvite, labId),
        acceptOverleafInvite(trimmedInvite).catch(() => null),
      ]);
      // Warm the clone cache in the background — no await, failure is silent.
      getAnalysisPaperMainFileCandidates(trimmedUrl, trimmedInvite).catch(() => null);
      onCreated(paper);
      setUrl('');
      setInviteUrl('');
      setShowHelp(false);
      onClose();
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Failed to create paper';
      setError(message);
      onFailed?.(message);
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
              Paste your Overleaf project URL and a collaborator invite link for the AI reviewer.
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
          Overleaf project URL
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
          Collaborator invite URL
        </label>
        <input
          type="url"
          value={inviteUrl}
          onChange={(e) => setInviteUrl(e.target.value)}
          placeholder="https://www.overleaf.com/project/.../invite/token/..."
          className="mt-1.5 w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />

        {/* Collapsible help */}
        <button
          type="button"
          onClick={() => setShowHelp((v) => !v)}
          className="mt-2 flex items-center gap-1 text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors"
        >
          {showHelp ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          How do I get these URLs?
        </button>
        {showHelp && (
          <div className="mt-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 px-4 py-3 text-xs text-neutral-600 dark:text-neutral-400 space-y-2">
            <p>
              <span className="font-semibold text-neutral-800 dark:text-neutral-200">Project URL</span>
              {' '}— copy it from your browser&apos;s address bar while the project is open.
              It looks like <span className="font-mono">overleaf.com/project/&lt;id&gt;</span>.
            </p>
            <p>
              <span className="font-semibold text-neutral-800 dark:text-neutral-200">Collaborator invite URL</span>
              {' '}— in Overleaf, go to <span className="font-semibold">Share → Invite by link</span>,
              copy the invite link, and paste it here. The AI reviewer needs editor access to leave comments.
            </p>
          </div>
        )}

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
