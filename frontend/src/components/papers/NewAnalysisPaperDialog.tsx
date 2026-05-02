'use client';

import { useEffect, useState } from 'react';
import {
  createAnalysisPaper,
  listVenues,
  type AnalysisPaperOut,
  type VenueOut,
} from '@/lib/api';

type Props = {
  open: boolean;
  labId: string;
  onClose: () => void;
  onCreated: (paper: AnalysisPaperOut) => void;
};

export function NewAnalysisPaperDialog({ open, labId, onClose, onCreated }: Props) {
  const [overleafUrl, setOverleafUrl] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [title, setTitle] = useState('');
  const [venueId, setVenueId] = useState<number | ''>('');
  const [venues, setVenues] = useState<VenueOut[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    listVenues(labId).then(setVenues).catch(() => setVenues([]));
  }, [open, labId]);

  if (!open) return null;

  const reset = () => {
    setOverleafUrl('');
    setInviteUrl('');
    setTitle('');
    setVenueId('');
    setError(null);
  };

  const submit = async () => {
    setError(null);
    if (!overleafUrl.trim()) { setError('Overleaf URL is required'); return; }
    if (!inviteUrl.trim()) { setError('Invite URL is required'); return; }
    if (!title.trim()) { setError('Title is required'); return; }
    setSubmitting(true);
    try {
      const paper = await createAnalysisPaper({
        overleaf_url: overleafUrl.trim(),
        overleaf_invite_url: inviteUrl.trim(),
        title: title.trim(),
        lab_id: labId,
        venue_id: venueId !== '' ? venueId : undefined,
      });
      onCreated(paper);
      reset();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create paper');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'mt-1.5 w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';
  const labelCls =
    'mt-4 block text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
              Add paper for analysis
            </h2>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
              The bot account must be invited as a collaborator on the Overleaf project.
            </p>
          </div>
          <button
            type="button"
            onClick={() => { reset(); onClose(); }}
            className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <label className={labelCls}>Title</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Paper title"
          autoFocus
          className={inputCls}
        />

        <label className={labelCls}>Overleaf project URL</label>
        <input
          type="url"
          value={overleafUrl}
          onChange={(e) => setOverleafUrl(e.target.value)}
          placeholder="https://www.overleaf.com/project/..."
          className={inputCls}
        />

        <label className={labelCls}>Overleaf invite URL <span className="text-red-500">*</span></label>
        <input
          type="url"
          value={inviteUrl}
          onChange={(e) => setInviteUrl(e.target.value)}
          placeholder="https://www.overleaf.com/read/..."
          className={inputCls}
        />
        <p className="mt-1 text-xs text-neutral-400 dark:text-neutral-500">
          Share → Anyone with link (read-only) URL, used by the bot to access the project.
        </p>

        <label className={labelCls}>Venue (optional)</label>
        <select
          value={venueId}
          onChange={(e) => setVenueId(e.target.value === '' ? '' : Number(e.target.value))}
          className={inputCls}
        >
          <option value="">— none —</option>
          {venues.map((v) => (
            <option key={v.id} value={v.id}>{v.name}</option>
          ))}
        </select>

        {error && (
          <p className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => { reset(); onClose(); }}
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
            {submitting ? 'Adding…' : 'Add paper'}
          </button>
        </div>
      </div>
    </div>
  );
}
