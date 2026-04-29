'use client';

import { useEffect, useState } from 'react';
import {
  ACTIVITY_LABEL,
  listLabActivity,
  listPaperActivity,
  type PaperActivity,
} from '@/lib/papers';

type Props = {
  scope: { paperId: string } | { labId: string };
};

export function ActivityFeed({ scope }: Props) {
  const [items, setItems] = useState<PaperActivity[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data =
          'paperId' in scope
            ? await listPaperActivity(scope.paperId)
            : await listLabActivity(scope.labId);
        if (!cancelled) setItems(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load activity');
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [scope]);

  if (error) {
    return (
      <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
        {error}
      </p>
    );
  }

  if (items === null) {
    return <p className="text-sm text-neutral-500">Loading activity…</p>;
  }

  if (items.length === 0) {
    return <p className="text-sm text-neutral-500">No activity yet.</p>;
  }

  return (
    <ol className="space-y-2">
      {items.map((a) => (
        <li
          key={a.id}
          className="flex items-start gap-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-neutral-900/60 px-3 py-2 text-sm"
        >
          <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-primary" />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-neutral-900 dark:text-neutral-100">
              {ACTIVITY_LABEL[a.event_type] ?? a.event_type}
            </p>
            <p className="mt-0.5 text-xs text-neutral-500">
              {new Date(a.created_at).toLocaleString()}
            </p>
            {Object.keys(a.payload || {}).length > 0 && (
              <pre className="mt-1 overflow-x-auto rounded-md bg-neutral-100 dark:bg-neutral-900 p-1.5 text-[10px] text-neutral-600 dark:text-neutral-400">
                {JSON.stringify(a.payload, null, 0)}
              </pre>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
