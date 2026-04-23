"use client";

import { useEffect, useState } from "react";
import LabActivityChart from "./LabActivityChart";
import LabHeatmap from "./LabHeatmap";
import { apiUrl } from "@/lib/api";

type UserScore = {
  user_id: string;
  score: number;
};

type LeaderboardData = {
  reviewers: UserScore[];
};

type ActivityItem = {
  user_id: string;
  reason: string;
  points: number;
};

export default function LabActivity({
  labId,
  mode = "host",
  currentUserId,
}: {
  labId: string;
  mode?: "host" | "attendee";
  currentUserId?: string;
}) {
  const [leaderboard, setLeaderboard] = useState<LeaderboardData | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchOptions = { credentials: 'include' as const };

    setLoading(true);
    const requests: Promise<any>[] = [
      fetch(apiUrl(`/score/lab/${labId}`), fetchOptions).then(res => res.json()),
    ];

    if (mode === "host") {
      requests.push(fetch(apiUrl(`/score/lab/${labId}/activity`), fetchOptions).then(res => res.json()));
    }

    Promise.all(requests).then(([leaderboardData, activityData]) => {
      setLeaderboard(leaderboardData);
      setActivity(mode === "host" ? (activityData || []) : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [labId, mode]);

  if (loading) {
    return (
      <div className="text-sm opacity-60">
        Loading lab analytics...
      </div>
    );
  }

  const top5 = (leaderboard?.reviewers || []).slice(0, 5);
  const myScore =
    mode === "attendee" && currentUserId
      ? (leaderboard?.reviewers || []).find((u) => u.user_id === currentUserId)?.score || 0
      : null;

  if (mode === "attendee") {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
          <h3 className="mb-2 text-sm uppercase tracking-wide opacity-70">My Score</h3>
          <div className="text-3xl font-semibold text-green-600 dark:text-green-400">{myScore ?? 0}</div>
        </div>

        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
          <h3 className="mb-4 text-sm uppercase tracking-wide opacity-70">Top 5 Reviewers</h3>

          {top5.length ? (
            top5.map((u, i) => (
              <div
                key={u.user_id}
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
    );
  }

  return (
    <div className="space-y-8">

      {/* LEADERBOARD */}
      <div className="grid grid-cols-1 gap-6">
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
