'use client';

import { useEffect, useState } from 'react';
import {
  ACTIVITY_LABEL,
  listLabActivity,
  listPaperActivity,
  type PaperActivity,
} from '@/lib/papers';
import { ActivityFeedSkeleton } from '@/components/ui/skeleton';
import { formatIstanbulDateTime } from '../../lib/time';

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
    return <ActivityFeedSkeleton />;
  }

  if (items.length === 0) {
    return <p className="text-sm text-neutral-500">No activity yet.</p>;
  }

  return (
    <ol className="space-y-2">
      {items.map((a) => (
        <ActivityItem key={a.id} activity={a} />
      ))}
    </ol>
  );
}

function ActivityItem({ activity: a }: { activity: PaperActivity }) {
  const [showDebug, setShowDebug] = useState(false);
  const hasPayload = Object.keys(a.payload || {}).length > 0;

  return (
    <li className="flex items-start gap-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-neutral-900/60 px-3 py-2 text-sm">
      <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-primary" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-medium text-neutral-900 dark:text-neutral-100">
            {ACTIVITY_LABEL[a.event_type] ?? a.event_type}
          </p>
          {hasPayload && (
            <button
              type="button"
              onClick={() => setShowDebug((v) => !v)}
              className="flex-shrink-0 text-[10px] uppercase tracking-wide text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300"
            >
              {showDebug ? 'Hide details' : 'Details'}
            </button>
          )}
        </div>
        <p className="mt-0.5 text-xs text-neutral-500">
          {formatIstanbulDateTime(a.created_at)}
        </p>
        {showDebug && hasPayload && (
          <pre className="mt-2 overflow-x-auto rounded-md bg-neutral-100 dark:bg-neutral-900 p-2 text-[10px] text-neutral-600 dark:text-neutral-400">
            {JSON.stringify(a.payload, null, 2)}
          </pre>
        )}
      </div>
    </li>
  );
}
