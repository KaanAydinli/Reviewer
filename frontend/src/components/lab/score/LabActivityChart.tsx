"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  getReviewerLeaderboard,
  getReviewerScoreTimeseries,
  type ReviewerLeaderboardItem,
  type ReviewerScoreTimeseriesItem,
} from "@/lib/papers";

type Mode = "average" | "single";

export default function LabActivityChart({ labId }: { labId: string }) {
  const [reviewers, setReviewers] = useState<ReviewerLeaderboardItem[]>([]);
  const [series, setSeries] = useState<
    Record<string, ReviewerScoreTimeseriesItem[]>
  >({});
  const [mode, setMode] = useState<Mode>("average");
  const [selectedUser, setSelectedUser] = useState<string>("");
  const [loading, setLoading] = useState(true);

  // Pull reviewers + their per-day average ratings
  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    (async () => {
      const list = await getReviewerLeaderboard(labId).catch(() => []);
      if (cancelled) return;

      const rated = list.filter((r) => r.rating_count > 0);
      setReviewers(rated);
      setSelectedUser((prev) => prev || rated[0]?.user.id || "");

      const allSeries = await Promise.all(
        rated.map((r) =>
          getReviewerScoreTimeseries(labId, r.user.id)
            .then((s) => [r.user.id, s] as const)
            .catch(() => [r.user.id, [] as ReviewerScoreTimeseriesItem[]] as const),
        ),
      );
      if (cancelled) return;

      const map: Record<string, ReviewerScoreTimeseriesItem[]> = {};
      for (const [uid, s] of allSeries) map[uid] = s;
      setSeries(map);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [labId]);

  const chartData = useMemo(() => {
    if (mode === "single") {
      return (series[selectedUser] || []).map((p) => ({
        date: p.date,
        average: p.average_rating,
      }));
    }
    // average across all reviewers per day
    const byDay: Record<string, { sum: number; count: number }> = {};
    for (const uid of Object.keys(series)) {
      for (const point of series[uid]) {
        if (!byDay[point.date]) byDay[point.date] = { sum: 0, count: 0 };
        byDay[point.date].sum += point.average_rating * point.rating_count;
        byDay[point.date].count += point.rating_count;
      }
    }
    return Object.entries(byDay)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, agg]) => ({
        date,
        average: agg.count ? Number((agg.sum / agg.count).toFixed(2)) : 0,
      }));
  }, [mode, selectedUser, series]);

  const headerLabel =
    mode === "average"
      ? "Lab average reviewer rating"
      : `${reviewers.find((r) => r.user.id === selectedUser)?.user.display_name ?? "Reviewer"} rating over time`;

  return (
    <div className="rounded-2xl border p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h3 className="text-sm opacity-70">{headerLabel}</h3>

        <div className="flex items-center gap-2">
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as Mode)}
            className="text-sm px-2 py-1 rounded border dark:bg-black"
          >
            <option value="average">Lab average</option>
            <option value="single">Single reviewer</option>
          </select>

          {mode === "single" && (
            <select
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
              className="text-sm px-2 py-1 rounded border dark:bg-black"
              disabled={!reviewers.length}
            >
              {reviewers.map((r) => (
                <option key={r.user.id} value={r.user.id}>
                  {r.user.display_name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {loading ? (
        <div className="text-sm opacity-60 py-12 text-center">
          Loading review scores...
        </div>
      ) : chartData.length ? (
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
            <XAxis dataKey="date" />
            <YAxis domain={[0, 5]} />
            <Tooltip />
            <Legend />
            <Area
              type="monotone"
              dataKey="average"
              stroke="#60a5fa"
              fill="#60a5fa"
              fillOpacity={0.25}
              name="Average rating"
            />
          </AreaChart>
        </ResponsiveContainer>
      ) : (
        <div className="text-sm opacity-60 py-12 text-center">
          No reviewer ratings yet
        </div>
      )}
    </div>
  );
}
