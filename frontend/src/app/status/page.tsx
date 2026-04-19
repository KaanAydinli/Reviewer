'use client';

import { useEffect, useState, useCallback } from 'react';
import { Activity } from 'lucide-react';
import Link from 'next/link';

type Status = 'operational' | 'degraded' | 'down' | 'checking';
type BarStatus = 'up' | 'degraded' | 'down' | null;

interface Service {
  name: string;
  description: string;
  status: Status;
  bars: BarStatus[];
  uptimePct: string | null;
}

const MONITOR_URL = process.env.NEXT_PUBLIC_MONITOR_URL ?? 'http://localhost:4000';

const SERVICES_CONFIG = [
  { id: 'console', name: 'Console', description: 'Web dashboard', url: null },
  { id: 'api', name: 'API', description: 'REST API', url: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000', endpoint: '/health' },
  { id: 'ai', name: 'AI Assistant', description: 'AI-powered review engine', url: process.env.NEXT_PUBLIC_AI_URL ?? 'http://localhost:2500', endpoint: '/health' },
];

const DAY_COUNTS = [30, 60, 90] as const;

const statusDot: Record<Status, string> = {
  operational: 'bg-emerald-400',
  degraded: 'bg-amber-400',
  down: 'bg-red-400',
  checking: 'bg-neutral-500 animate-pulse',
};

const statusLabel: Record<Status, string> = {
  operational: 'Operational',
  degraded: 'Degraded',
  down: 'Down',
  checking: 'Checking',
};

const statusColor: Record<Status, string> = {
  operational: 'text-emerald-400',
  degraded: 'text-amber-400',
  down: 'text-red-400',
  checking: 'text-neutral-400',
};

const barBg: Record<string, string> = {
  up: 'bg-emerald-400',
  degraded: 'bg-amber-400',
  down: 'bg-red-400',
};

export default function StatusPage() {
  const [services, setServices] = useState<Service[]>(
    SERVICES_CONFIG.map((s) => ({
      name: s.name,
      description: s.description,
      status: 'checking',
      bars: [],
      uptimePct: null,
    }))
  );
  const [days, setDays] = useState<(typeof DAY_COUNTS)[number]>(30);

  // Direct health checks for live status
  const checkLive = useCallback(async (): Promise<Record<string, Status>> => {
    const results: Record<string, Status> = {};
    await Promise.all(
      SERVICES_CONFIG.map(async (cfg) => {
        if (!cfg.url) {
          results[cfg.id] = 'operational';
          return;
        }
        try {
          const res = await fetch(`${cfg.url}${cfg.endpoint}`, {
            cache: 'no-store',
            signal: AbortSignal.timeout(5000),
          });
          results[cfg.id] = res.ok ? 'operational' : 'degraded';
        } catch {
          results[cfg.id] = 'down';
        }
      })
    );
    return results;
  }, []);

  // Fetch historical data from monitor
  const fetchHistory = useCallback(async (numDays: number) => {
    try {
      const res = await fetch(`${MONITOR_URL}/api/status?days=${numDays}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }, []);

  const refresh = useCallback(async () => {
    const [liveStatuses, history] = await Promise.all([
      checkLive(),
      fetchHistory(days),
    ]);

    setServices(
      SERVICES_CONFIG.map((cfg) => {
        const monitorData = history?.services?.[cfg.id];
        return {
          name: cfg.name,
          description: cfg.description,
          status: liveStatuses[cfg.id] ?? 'down',
          bars: monitorData?.bars?.map((b: { status: BarStatus }) => b.status) ?? Array(days).fill(null),
          uptimePct: monitorData?.uptime_pct != null ? `${monitorData.uptime_pct}%` : null,
        };
      })
    );
  }, [checkLive, fetchHistory, days]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 30000);
    return () => clearInterval(id);
  }, [refresh]);

  const overall: Status = services.some((s) => s.status === 'checking')
    ? 'checking'
    : services.every((s) => s.status === 'operational')
      ? 'operational'
      : services.some((s) => s.status === 'down')
        ? 'down'
        : 'degraded';

  const bannerStyles: Record<Status, { bg: string; text: string; label: string }> = {
    operational: { bg: 'bg-emerald-500/10 border-emerald-500/20', text: 'text-emerald-400', label: 'All Systems Operational' },
    degraded: { bg: 'bg-amber-500/10 border-amber-500/20', text: 'text-amber-400', label: 'Partial System Outage' },
    down: { bg: 'bg-red-500/10 border-red-500/20', text: 'text-red-400', label: 'Major System Outage' },
    checking: { bg: 'bg-neutral-500/10 border-neutral-500/20', text: 'text-neutral-400', label: 'Checking Systems...' },
  };

  const banner = bannerStyles[overall];

  return (
    <div className="min-h-screen bg-[#0a0e17] text-neutral-200">
      <div className="max-w-[680px] mx-auto px-6 py-12">

        {/* Header */}
        <Link href="/" className="inline-flex items-center gap-2.5 mb-10 group">
          <Activity className="w-5 h-5 text-emerald-400 group-hover:text-emerald-300 transition-colors" />
          <span className="text-[15px]">
            <span className="font-semibold text-white">Overleaf AI</span>
            <span className="text-neutral-500 ml-1.5">Status</span>
          </span>
        </Link>

        {/* Overall Banner */}
        <div className={`rounded-lg border px-5 py-3.5 mb-10 ${banner.bg}`}>
          <div className="flex items-center gap-2.5">
            <div className={`w-2.5 h-2.5 rounded-full ${statusDot[overall]}`} />
            <span className={`text-[15px] font-medium ${banner.text}`}>{banner.label}</span>
          </div>
        </div>

        {/* Service List */}
        <div className="rounded-lg border border-neutral-800 bg-[#0f1320] divide-y divide-neutral-800 mb-14">
          {services.map((svc) => (
            <div key={svc.name} className="flex items-center justify-between px-5 py-4">
              <div className="flex items-baseline gap-2.5">
                <span className="text-[14px] font-medium text-white">{svc.name}</span>
                <span className="text-[13px] text-neutral-500">{svc.description}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-[13px] font-medium ${statusColor[svc.status]}`}>
                  {statusLabel[svc.status]}
                </span>
                <div className={`w-2 h-2 rounded-full ${statusDot[svc.status]}`} />
              </div>
            </div>
          ))}
        </div>

        {/* Uptime Section */}
        <div className="mb-14">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-[13px] font-semibold text-neutral-400 uppercase tracking-wider">Uptime</h2>
            <div className="flex items-center rounded-md border border-neutral-700 overflow-hidden text-[12px]">
              {DAY_COUNTS.map((d) => (
                <button
                  key={d}
                  onClick={() => setDays(d)}
                  className={`px-2.5 py-1 transition-colors ${
                    days === d
                      ? 'bg-neutral-800 text-white font-medium'
                      : 'text-neutral-500 hover:text-neutral-300'
                  }`}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-8">
            {services.map((svc) => (
              <div key={svc.name}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[13px] font-medium text-white">{svc.name}</span>
                  <span className="text-[13px] text-neutral-500 font-mono">
                    {svc.uptimePct ? `${svc.uptimePct} uptime` : 'No data yet'}
                  </span>
                </div>
                <div className="flex gap-[3px] h-10">
                  {svc.bars.map((bar, i) => (
                    <div
                      key={i}
                      className={`flex-1 rounded-sm ${bar ? barBg[bar] : 'bg-neutral-800'}`}
                    />
                  ))}
                </div>
                <div className="flex justify-between mt-1.5">
                  <span className="text-[11px] text-neutral-600">{days} days ago</span>
                  <span className="text-[11px] text-neutral-600">Today</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Incidents */}
        <div>
          <h2 className="text-[13px] font-semibold text-neutral-400 uppercase tracking-wider mb-4">Incidents</h2>
          <div className="rounded-lg border border-neutral-800 bg-[#0f1320] px-5 py-10 text-center">
            <p className="text-[14px] text-neutral-400">No incidents reported in the past {days} days.</p>
            <p className="text-[13px] text-neutral-600 mt-1">All systems have been running smoothly.</p>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-14 text-center">
          <p className="text-[12px] text-neutral-600">Overleaf AI &middot; Automated Academic Review Platform</p>
        </div>
      </div>
    </div>
  );
}
