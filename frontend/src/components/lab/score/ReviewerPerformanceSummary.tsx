"use client";

import { useEffect, useState } from "react";
import {
  getReviewerPerformanceStats,
  type ReviewerPerformanceStats,
  type ReviewerPerformancePeriodStats,
} from "@/lib/papers";

type PeriodKey = "overall" | "monthly" | "yearly";

const PERIOD_LABELS: Record<PeriodKey, string> = {
  overall: "Overall",
  monthly: "Monthly",
  yearly: "Yearly",
};

function MetricCard({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "neutral" | "green" | "red" | "amber" | "blue";
}) {
  const toneClass: Record<typeof tone, string> = {
    neutral: "text-neutral-900 dark:text-neutral-100",
    green: "text-green-600 dark:text-green-400",
    red: "text-red-600 dark:text-red-400",
    amber: "text-amber-600 dark:text-amber-400",
    blue: "text-blue-600 dark:text-blue-400",
  };

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-white/5 p-3">
      <div className="text-[11px] uppercase tracking-wide opacity-60">{label}</div>
      <div className={`mt-1 text-lg font-semibold ${toneClass[tone]}`}>{value}</div>
    </div>
  );
}

function PeriodStatsGrid({ stats }: { stats: ReviewerPerformancePeriodStats }) {
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <MetricCard label="Assigned" value={String(stats.assigned_count)} tone="blue" />
      <MetricCard label="Completed" value={String(stats.completed_count)} tone="green" />
      <MetricCard
        label="Acceptance"
        value={`${stats.acceptance_rate.toFixed(0)}%`}
        tone="green"
      />
      <MetricCard
        label="Rejection"
        value={`${stats.rejection_rate.toFixed(0)}%`}
        tone="red"
      />
      <MetricCard
        label="On time"
        value={`${stats.on_time_count} (${stats.on_time_rate.toFixed(0)}%)`}
        tone="green"
      />
      <MetricCard
        label="Delayed"
        value={`${stats.delayed_count} (${stats.delayed_rate.toFixed(0)}%)`}
        tone="amber"
      />
      <MetricCard
        label="Average score"
        value={stats.average_score.toFixed(2)}
        tone="blue"
      />
      <MetricCard
        label="Quality"
        value={stats.average_quality_score.toFixed(2)}
        tone="blue"
      />
      <MetricCard
        label="Quantity"
        value={stats.average_quantity_score.toFixed(2)}
        tone="blue"
      />
      <MetricCard
        label="Timeliness"
        value={stats.average_timeliness_score.toFixed(2)}
        tone="blue"
      />
      <MetricCard label="Pending" value={String(stats.pending_count)} tone="amber" />
    </div>
  );
}

export default function ReviewerPerformanceSummary({
  labId,
  userId,
}: {
  labId: string;
  userId: string;
}) {
  const [stats, setStats] = useState<ReviewerPerformanceStats | null>(null);
  const [period, setPeriod] = useState<PeriodKey>("overall");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    getReviewerPerformanceStats(labId, userId)
      .then((result) => {
        if (!cancelled) setStats(result);
      })
      .catch(() => {
        if (!cancelled) setStats(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [labId, userId]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur space-y-3">
        <div className="h-4 w-40 animate-pulse rounded bg-neutral-200/70 dark:bg-neutral-800/70" />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 11 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-neutral-200/70 dark:bg-neutral-800/70" />
          ))}
        </div>
      </div>
    );
  }

  if (!stats) return null;

  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h3 className="text-sm uppercase tracking-wide opacity-70">
          Reviewer Performance
        </h3>
        <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 p-1 bg-white/50 dark:bg-white/10">
          {(["overall", "monthly", "yearly"] as PeriodKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                period === key
                  ? "bg-primary text-white"
                  : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white"
              }`}
            >
              {PERIOD_LABELS[key]}
            </button>
          ))}
        </div>
      </div>

      <PeriodStatsGrid stats={stats[period]} />
    </div>
  );
}
