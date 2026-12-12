import { createServer } from "node:http";
import Database from "better-sqlite3";

// ── Config ──────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT ?? process.env.MONITOR_PORT ?? "4000", 10);
const HOST = process.env.MONITOR_HOST ?? "0.0.0.0";
const CHECK_INTERVAL_MS = parseInt(process.env.CHECK_INTERVAL_MS ?? "60000", 10); // 1 min default

const SERVICES = [
  {
    id: "console",
    name: "Console",
    url: process.env.CONSOLE_URL ?? "http://localhost:3000",
  },
  {
    id: "api",
    name: "API",
    url: process.env.API_URL ?? "http://localhost:8000",
    endpoint: "/health",
  },
  {
    id: "ai",
    name: "AI Assistant",
    url: process.env.AI_URL ?? "http://localhost:2500",
    endpoint: "/health",
  },
];

// ── Database ────────────────────────────────────────────────────
const DB_PATH = process.env.DB_PATH ?? "/data/uptime.db";
console.log(`[db] opening ${DB_PATH}`);
const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS checks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    service_id TEXT    NOT NULL,
    status     TEXT    NOT NULL CHECK(status IN ('up','degraded','down')),
    latency_ms INTEGER,
    checked_at TEXT    NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_checks_service_date
    ON checks(service_id, checked_at);
`);

const insertCheck = db.prepare(
  "INSERT INTO checks (service_id, status, latency_ms) VALUES (?, ?, ?)"
);

// Get daily aggregated status for a service over N days.
// A day is 'down' if >50% of checks that day were down,
// 'degraded' if any check was degraded/down, else 'up'.
const dailyStatus = db.prepare(`
  SELECT
    date(checked_at) as day,
    SUM(CASE WHEN status = 'up' THEN 1 ELSE 0 END) as up_count,
    SUM(CASE WHEN status = 'degraded' THEN 1 ELSE 0 END) as degraded_count,
    SUM(CASE WHEN status = 'down' THEN 1 ELSE 0 END) as down_count,
    COUNT(*) as total
  FROM checks
  WHERE service_id = ?
    AND checked_at >= datetime('now', ? || ' days')
  GROUP BY date(checked_at)
  ORDER BY day ASC
`);

const uptimePercent = db.prepare(`
  SELECT
    ROUND(
      CAST(SUM(CASE WHEN status = 'up' THEN 1 ELSE 0 END) AS REAL)
      / COUNT(*) * 100, 2
    ) as pct
  FROM checks
  WHERE service_id = ?
    AND checked_at >= datetime('now', ? || ' days')
`);

// Most recent check per service
const latestCheck = db.prepare(`
  SELECT status, latency_ms, checked_at
  FROM checks
  WHERE service_id = ?
  ORDER BY id DESC
  LIMIT 1
`);

// ── Health checker ──────────────────────────────────────────────
async function checkService(svc) {
  const url = svc.endpoint ? `${svc.url}${svc.endpoint}` : svc.url;
  console.log(`[check] ${svc.id}: fetching ${url}`);
  const start = performance.now();
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(10000),
    });
    const latency = Math.round(performance.now() - start);
    if (!res.ok) {
      console.log(`[check] ${svc.id}: degraded — HTTP ${res.status} ${res.statusText} (${latency}ms)`);
      return { status: "degraded", latency };
    }
    return { status: "up", latency };
  } catch (err) {
    console.log(`[check] ${svc.id}: down — ${err.constructor.name}: ${err.message}`);
    return { status: "down", latency: null };
  }
}

async function runChecks() {
  for (const svc of SERVICES) {
    const result = await checkService(svc);
    insertCheck.run(svc.id, result.status, result.latency);
  }
}

// ── API helpers ─────────────────────────────────────────────────
function getServiceData(serviceId, days) {
  const rows = dailyStatus.all(serviceId, `-${days}`);
  const pctRow = uptimePercent.get(serviceId, `-${days}`);

  // Build a map of day -> status
  const dayMap = {};
  for (const row of rows) {
    if (row.down_count > row.total * 0.5) {
      dayMap[row.day] = "down";
    } else if (row.down_count > 0 || row.degraded_count > 0) {
      dayMap[row.day] = "degraded";
    } else {
      dayMap[row.day] = "up";
    }
  }

  // Fill in all days in range
  const bars = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    bars.push({ date: key, status: dayMap[key] ?? null }); // null = no data
  }

  return {
    bars,
    uptime_pct: pctRow?.pct ?? null,
  };
}

function sendJson(res, code, data) {
  res.writeHead(code, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
  });
  res.end(JSON.stringify(data));
}

// ── HTTP server ─────────────────────────────────────────────────
const server = createServer((req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
    });
    res.end();
    return;
  }

  const url = new URL(req.url ?? "/", `http://${HOST}:${PORT}`);

  // GET /health
  if (url.pathname === "/health") {
    sendJson(res, 200, { status: "ok" });
    return;
  }

  // GET /api/status?days=30
  if (url.pathname === "/api/status") {
    const days = parseInt(url.searchParams.get("days") ?? "30", 10);
    const clamped = Math.min(Math.max(days, 1), 365);

    const result = {};
    for (const svc of SERVICES) {
      const latest = latestCheck.get(svc.id);
      const liveStatus = latest?.status ?? "down";
      result[svc.id] = {
        name: svc.name,
        status: liveStatus === "up" ? "operational" : liveStatus,
        ...getServiceData(svc.id, clamped),
      };
    }

    sendJson(res, 200, { days: clamped, services: result });
    return;
  }

  sendJson(res, 404, { error: "Not found" });
});

// ── Start ───────────────────────────────────────────────────────
// Run first check immediately, then on interval
runChecks().then(() => {
  console.log(`Initial health checks complete.`);
});
setInterval(runChecks, CHECK_INTERVAL_MS);

server.listen(PORT, "::", () => {
  console.log(`Monitor listening on http://${HOST}:${PORT}`);
  console.log(`Check interval: ${CHECK_INTERVAL_MS / 1000}s`);
  console.log(`Monitoring ${SERVICES.length} services`);
});
