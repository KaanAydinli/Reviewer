"use client";

import { useEffect, useState } from "react";
import dayjs from "dayjs";
import { getReviewHeatmap, type ReviewHeatmapItem } from "@/lib/papers";

export default function LabHeatmap({ labId }: { labId: string }) {
  const [data, setData] = useState<Record<string, number>>({});

  useEffect(() => {
    getReviewHeatmap(labId)
      .then((res: ReviewHeatmapItem[]) => {
        const map: Record<string, number> = {};
        res.forEach((d) => (map[d.date] = d.count));
        setData(map);
      })
      .catch(() => setData({}));
  }, [labId]);

  const days = Array.from({ length: 365 }).map((_, i) =>
    dayjs().subtract(364 - i, "day"),
  );

  const weeks: dayjs.Dayjs[][] = [];
  let currentWeek: dayjs.Dayjs[] = [];

  days.forEach((d, i) => {
    currentWeek.push(d);
    if (d.day() === 6 || i === days.length - 1) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  });

  // Each cell = a day; intensity = number of reviews completed that day.
  const getColor = (value: number) => {
    if (!value) return "bg-neutral-200 dark:bg-neutral-800";
    if (value < 2) return "bg-green-200";
    if (value < 4) return "bg-green-400";
    if (value < 7) return "bg-green-600";
    return "bg-green-800";
  };

  const totalReviews = Object.values(data).reduce((a, b) => a + b, 0);

  return (
    <div className="rounded-2xl border p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm uppercase opacity-70">Review Activity</h3>
        <span className="text-xs opacity-60">
          {totalReviews} review{totalReviews === 1 ? "" : "s"} · last 365 days
        </span>
      </div>

      <div className="flex gap-1 overflow-x-auto">
        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col gap-1">
            {week.map((day, di) => {
              const key = day.format("YYYY-MM-DD");
              const count = data[key] || 0;
              const label = count
                ? `${key} — ${count} review${count === 1 ? "" : "s"} completed`
                : `${key} — no reviews`;

              return (
                <div
                  key={di}
                  title={label}
                  className={`w-3 h-3 rounded-sm ${getColor(count)}`}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
