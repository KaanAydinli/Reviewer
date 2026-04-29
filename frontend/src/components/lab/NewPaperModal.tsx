'use client';

import { useState } from 'react';
import { X, FilePlus } from 'lucide-react';
import { createPaper } from '@/lib/api';
import type { PaperOut } from '@/lib/api';

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated: (paper: PaperOut) => void;
  labId?: string;
  /** Pre-fill creator as an author (pass current user's display name) */
  currentUserName?: string;
};

export function NewPaperModal({ open, onClose, onCreated, labId, currentUserName }: Props) {
  const [title, setTitle] = useState('');
  const [overleafUrl, setOverleafUrl] = useState('');
  const [overleafInviteUrl, setOverleafInviteUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const reset = () => {
    setTitle('');
    setOverleafUrl('');
    setOverleafInviteUrl('');
    setError(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !overleafUrl.trim() || !overleafInviteUrl.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const paper = await createPaper({
        title: title.trim(),
        overleaf_url: overleafUrl.trim(),
        overleaf_invite_url: overleafInviteUrl.trim(),
        lab_id: labId,
        authors: currentUserName ? [currentUserName] : [],
      });
      onCreated(paper);
      reset();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create paper');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-[80] bg-black/40 backdrop-blur-[2px]" onClick={handleClose} />

      {/* Modal card */}
      <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 pointer-events-none">
        <form
          onSubmit={handleSubmit}
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-md bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-3xl shadow-2xl p-6 flex flex-col gap-5"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
                <FilePlus size={15} className="text-primary" />
              </div>
              <h2 className="text-sm font-semibold text-foreground">New Paper</h2>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="w-7 h-7 rounded-lg bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 flex items-center justify-center text-neutral-500 transition"
            >
              <X size={13} />
            </button>
          </div>

          {/* Fields */}
          <div className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Title <span className="text-red-400">*</span>
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Paper title..."
                className="w-full border border-neutral-200 dark:border-neutral-700 rounded-xl px-3 py-2 text-sm bg-white dark:bg-neutral-900 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Overleaf URL <span className="text-red-400">*</span>
              </label>
              <input
                required
                value={overleafUrl}
                onChange={(e) => setOverleafUrl(e.target.value)}
                placeholder="https://www.overleaf.com/project/..."
                className="w-full border border-neutral-200 dark:border-neutral-700 rounded-xl px-3 py-2 text-sm bg-white dark:bg-neutral-900 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Overleaf Invite URL <span className="text-red-400">*</span>
              </label>
              <input
                required
                value={overleafInviteUrl}
                onChange={(e) => setOverleafInviteUrl(e.target.value)}
                placeholder="https://www.overleaf.com/project/.../invite/..."
                className="w-full border border-neutral-200 dark:border-neutral-700 rounded-xl px-3 py-2 text-sm bg-white dark:bg-neutral-900 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
              />
            </div>
          </div>

          {error && <p className="text-xs text-red-500 dark:text-red-400">{error}</p>}

          {/* Actions */}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 px-4 py-2 rounded-xl border border-border bg-card text-foreground text-sm font-medium hover:bg-muted/60 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !title.trim() || !overleafUrl.trim() || !overleafInviteUrl.trim()}
              className="flex-1 px-4 py-2 rounded-xl bg-gradient-to-r from-primary to-accent-foreground dark:to-accent text-white text-sm font-medium hover:opacity-90 transition disabled:opacity-50"
            >
              {loading ? 'Creating...' : 'Create Draft'}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
