"use client";

import { useEffect, useState } from "react";
import dayjs from "dayjs";

type HeatmapItem = {
  date: string;
  count: number;
};

export default function LabHeatmap({ labId }: { labId: string }) {
  const [data, setData] = useState<Record<string, number>>({});

  useEffect(() => {
    const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000';
    fetch(`${API_BASE}/score/lab/${labId}/heatmap`, { credentials: 'include' })
      .then(res => res.json())
      .then((res: HeatmapItem[]) => {
        const map: Record<string, number> = {};
        res.forEach(d => (map[d.date] = d.count));
        setData(map);
      });
  }, [labId]);

  // 🔹 son 90 gün
  const days = Array.from({ length: 90 }).map((_, i) =>
    dayjs().subtract(89 - i, "day")
  );

  // 🔹 haftalara böl
  const weeks: dayjs.Dayjs[][] = [];
  let currentWeek: dayjs.Dayjs[] = [];

  days.forEach((d, i) => {
    currentWeek.push(d);

    if (d.day() === 6 || i === days.length - 1) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  });

  const getColor = (value: number) => {
    if (!value) return "bg-neutral-200 dark:bg-neutral-800";
    if (value < 10) return "bg-green-200";
    if (value < 20) return "bg-green-400";
    if (value < 40) return "bg-green-600";
    return "bg-green-800";
  };

  return (
    <div className="rounded-2xl border p-4 bg-white/60 dark:bg-white/5 backdrop-blur">
      <h3 className="mb-4 text-sm uppercase opacity-70">Lab Activity</h3>

      <div className="flex gap-1 overflow-x-auto">

        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col gap-1">
            {week.map((day, di) => {
              const key = day.format("YYYY-MM-DD");
              const count = data[key] || 0;

              return (
                <div
                  key={di}
                  title={`${key} → ${count}`}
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