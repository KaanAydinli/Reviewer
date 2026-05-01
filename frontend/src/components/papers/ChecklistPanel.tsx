'use client';

import { useState } from 'react';
import { updateChecklist, type Paper } from '@/lib/papers';

type Props = {
  paper: Paper;
  onUpdated: (paper: Paper) => void;
};

const ITEMS: { key: string; label: string; description: string }[] = [
  {
    key: 'addressed_ai_comments',
    label: 'Reviewed and addressed AI comments',
    description: 'Open the Overleaf project and resolve every comment posted by the AI reviewer.',
  },
  {
    key: 'verified_citations',
    label: 'Verified citations',
    description: 'Spot-check that BibTeX entries match what is cited inline.',
  },
  {
    key: 'verified_format',
    label: 'Confirmed paper formatting',
    description: 'Margins, fonts, page count and venue-specific rules are met.',
  },
  {
    key: 'reread_abstract',
    label: 'Re-read abstract & conclusion',
    description: 'Make sure the framing still matches the final claims.',
  },
];

export function ChecklistPanel({ paper, onUpdated }: Props) {
  const [state, setState] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const item of ITEMS) {
      init[item.key] = Boolean(paper.meta.checklist_state?.[item.key]);
    }
    return init;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allDone = ITEMS.every((i) => state[i.key]);

  const toggle = (key: string) =>
    setState((m) => ({ ...m, [key]: !m[key] }));

  const save = async (markComplete: boolean) => {
    setError(null);
    setBusy(true);
    try {
      const updated = await updateChecklist(paper.id, state, markComplete);
      onUpdated(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save checklist');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {ITEMS.map((item) => (
          <li
            key={item.key}
            className="flex items-start gap-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3"
          >
            <input
              id={item.key}
              type="checkbox"
              checked={Boolean(state[item.key])}
              onChange={() => toggle(item.key)}
              className="mt-1 h-4 w-4 accent-primary"
            />
            <label htmlFor={item.key} className="flex-1 cursor-pointer">
              <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                {item.label}
              </p>
              <p className="text-xs text-neutral-500">{item.description}</p>
            </label>
          </li>
        ))}
      </ul>

      {error && (
        <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => save(false)}
          className="rounded-lg border border-neutral-200 dark:border-neutral-700 px-3 py-1.5 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50"
        >
          Save progress
        </button>
        <button
          type="button"
          disabled={!allDone || busy}
          onClick={() => save(true)}
          className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:opacity-90 disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Mark ready to submit'}
        </button>
      </div>
    </div>
  );
}
