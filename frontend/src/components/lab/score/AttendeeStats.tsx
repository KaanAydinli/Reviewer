"use client";

import { useEffect, useState } from "react";
import { getReviewerStats, type ReviewerStats } from "@/lib/papers";

export default function AttendeeStats({
  labId,
  userId,
}: {
  labId: string;
  userId: string;
}) {
  const [stats, setStats] = useState<ReviewerStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    
    getReviewerStats(labId, userId)
      .then((s) => {
        if (!cancelled) setStats(s);
      })
      .catch(() => setStats(null))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    
    return () => {
      cancelled = true;
    };
  }, [labId, userId]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
        <h3 className="mb-4 text-sm uppercase tracking-wide opacity-70">
          Deadline Compliance
        </h3>
        <div className="grid grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2">
              <div className="h-3 bg-neutral-200/70 dark:bg-neutral-800/70 rounded w-16 animate-pulse" />
              <div className="h-6 bg-neutral-200/70 dark:bg-neutral-800/70 rounded animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!stats) return null;

  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
      <h3 className="mb-4 text-sm uppercase tracking-wide opacity-70">
        Deadline Compliance
      </h3>
      <div className="grid grid-cols-3 gap-4 text-sm">
        <div>
          <div className="opacity-60 text-xs uppercase tracking-wide">
            On Time
          </div>
          <div className="text-2xl font-semibold text-green-600 dark:text-green-400">
            {stats.on_time}
          </div>
          {stats.on_time + stats.missed > 0 && (
            <p className="text-xs opacity-60 mt-1">
              {((stats.on_time / (stats.on_time + stats.missed)) * 100).toFixed(0)}%
            </p>
          )}
        </div>
        <div>
          <div className="opacity-60 text-xs uppercase tracking-wide">
            Missed
          </div>
          <div className="text-2xl font-semibold text-red-600 dark:text-red-400">
            {stats.missed}
          </div>
        </div>
        <div>
          <div className="opacity-60 text-xs uppercase tracking-wide">
            Pending
          </div>
          <div className="text-2xl font-semibold text-amber-600 dark:text-amber-400">
            {stats.pending}
          </div>
        </div>
      </div>
    </div>
  );
}
