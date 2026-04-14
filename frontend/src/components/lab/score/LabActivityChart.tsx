"use client";

import { useEffect, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

export default function LabActivityChart({ labId }: { labId: string }) {
  const [data, setData] = useState<any[]>([]);
  const [users, setUsers] = useState<string[]>([]);
  const [selectedUser, setSelectedUser] = useState<string>("");

  // 🔹 kullanıcıları al
  useEffect(() => {
    const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000';
    fetch(`${API_BASE}/score/lab/${labId}`, { credentials: 'include' })
      .then(res => res.json())
      .then(res => {
        const all = [
          ...res.authors.map((u: any) => u.user_id),
          ...res.reviewers.map((u: any) => u.user_id),
        ];
        const unique = [...new Set(all)];
        setUsers(unique);
        setSelectedUser(unique[0]);
      });
  }, [labId]);

  // 🔥 LIVE UPDATE (2 saniye)
  useEffect(() => {
    if (!selectedUser) return;

    const fetchData = () => {
      const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000';
      fetch(
        `${API_BASE}/score/lab/${labId}/user/${selectedUser}/timeseries-role`,
        { credentials: 'include' }
      )
        .then(res => res.json())
        .then(setData);
    };

    fetchData();
    const interval = setInterval(fetchData, 2000);

    return () => clearInterval(interval);
  }, [selectedUser, labId]);

  return (
    <div className="rounded-2xl border p-4 bg-white/60 dark:bg-white/5 backdrop-blur">

      {/* HEADER */}
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-sm opacity-70"> User Activity</h3>

        <select
          value={selectedUser}
          onChange={(e) => setSelectedUser(e.target.value)}
          className="text-sm px-2 py-1 rounded border dark:bg-black"
        >
          {users.map(u => (
            <option key={u}>{u}</option>
          ))}
        </select>
      </div>

      {/* CHART */}
      <AreaChart width={750} height={300} data={data}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />

        <XAxis dataKey="date" />
        <YAxis /> {/* 🔥 BU YOKTU → ŞİMDİ VAR */}

        <Tooltip />
        <Legend />

        {/* AUTHOR */}
        <Area
          type="monotone"
          dataKey="author"
          stroke="#4ade80"
          fill="#4ade80"
          fillOpacity={0.2}
          name="Author"
        />

        {/* REVIEWER */}
        <Area
          type="monotone"
          dataKey="reviewer"
          stroke="#60a5fa"
          fill="#60a5fa"
          fillOpacity={0.2}
          name="Reviewer"
        />
      </AreaChart>
    </div>
  );
}