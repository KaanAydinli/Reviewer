"use client";

import { useEffect, useState } from "react";
import LabActivityChart from "./LabActivityChart";
import LabHeatmap from "./LabHeatmap";

type UserScore = {
  user_id: string;
  score: number;
};

type LeaderboardData = {
  authors: UserScore[];
  reviewers: UserScore[];
};

type ActivityItem = {
  user_id: string;
  reason: string;
  points: number;
};

type UserTotal = {
  user_id: string;
  author: number;
  reviewer: number;
  total: number;
};

export default function LabActivity({ labId }: { labId: string }) {
  const [leaderboard, setLeaderboard] = useState<LeaderboardData | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [totals, setTotals] = useState<UserTotal[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000';
    const fetchOptions = { credentials: 'include' as const };

    setLoading(true);
    Promise.all([
      fetch(`${API_BASE}/score/lab/${labId}`, fetchOptions).then(res => res.json()),
      fetch(`${API_BASE}/score/lab/${labId}/activity`, fetchOptions).then(res => res.json()),
      fetch(`${API_BASE}/score/lab/${labId}/totals`, fetchOptions).then(res => res.json()),
    ]).then(([leaderboardData, activityData, totalsData]) => {
      setLeaderboard(leaderboardData);
      setActivity(activityData);
      setTotals(totalsData);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [labId]);

  if (loading) {
    return (
      <div className="text-sm opacity-60">
        Loading lab analytics...
      </div>
    );
  }

  return (
    <div className="space-y-8">

      {/* LEADERBOARD */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* AUTHORS */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
          <h3 className="mb-4 text-sm uppercase tracking-wide opacity-70">
            Authors
          </h3>

          {leaderboard?.authors?.length ? (
            leaderboard.authors.map((u, i) => (
              <div
                key={i}
                className="flex justify-between items-center py-2 border-b border-neutral-200 dark:border-neutral-800 last:border-none text-sm"
              >
                <span className="flex gap-2">
                  <span className="opacity-50">{i + 1}.</span>
                  {u.user_id}
                </span>
                <span className="font-medium">{u.score}</span>
              </div>
            ))
          ) : (
            <div className="text-sm opacity-50">No author scores</div>
          )}
        </div>

        {/* REVIEWERS */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
          <h3 className="mb-4 text-sm uppercase tracking-wide opacity-70">
            Reviewers
          </h3>

          {leaderboard?.reviewers?.length ? (
            leaderboard.reviewers.map((u, i) => (
              <div
                key={i}
                className="flex justify-between items-center py-2 border-b border-neutral-200 dark:border-neutral-800 last:border-none text-sm"
              >
                <span className="flex gap-2">
                  <span className="opacity-50">{i + 1}.</span>
                  {u.user_id}
                </span>
                <span className="font-medium">{u.score}</span>
              </div>
            ))
          ) : (
            <div className="text-sm opacity-50">No reviewer scores</div>
          )}
        </div>

      </div>
      {/* 🟩 HEATMAP */}
      <LabHeatmap labId={labId} />
      {/* 📈 ACTIVITY CHART */}
      <LabActivityChart labId={labId} />

      {/* ⚡ ACTIVITY LOG */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
        <h3 className="mb-4 text-sm uppercase tracking-wide opacity-70">
          Activity
        </h3>

        {activity.length ? (
          activity.map((a, i) => (
            <div
              key={i}
              className="flex justify-between items-center py-2 border-b border-neutral-200 dark:border-neutral-800 last:border-none text-sm"
            >
              <span>
                {a.user_id} → {a.reason}
              </span>

              <span className="font-medium text-green-500">
                +{a.points}
              </span>
            </div>
          ))
        ) : (
          <div className="text-sm opacity-50">No activity yet</div>
        )}
      </div>

    </div>
  );
}