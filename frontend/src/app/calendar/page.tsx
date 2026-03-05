"use client";

import { useState } from "react";
import Navigation from "@/components/navigation/Navigation";

type LabCalendar = {
  id: string;
  name: string;
  color: string;
  visible: boolean;
};

type CalEvent = {
  id: number;
  title: string;
  labId: string;
  date: string;
  startTime?: string;
  endTime?: string;
  allDay?: boolean;
};

type ViewMode = "month" | "week" | "day";

const WEEK_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEK_DAYS_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday"
];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

const initialLabs: LabCalendar[] = [
  { id: "human-sensing", name: "Human Sensing Lab", color: "#22c55e", visible: true },
  { id: "optics-signals", name: "Optics & Signals Lab", color: "#0ea5e9", visible: true },
  { id: "ml-systems", name: "ML Systems Lab", color: "#a855f7", visible: true }
];

const today = new Date();
const pad = (n: number) => String(n).padStart(2, "0");
const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;

const sampleEvents: CalEvent[] = [
  {
    id: 1,
    title: "Lab meeting — sensors",
    labId: "human-sensing",
    date: todayStr,
    startTime: "10:00",
    endTime: "11:30"
  },
  {
    id: 2,
    title: "Paper review deadline",
    labId: "optics-signals",
    date: todayStr,
    allDay: true
  },
  {
    id: 3,
    title: "Pipeline deployment check",
    labId: "ml-systems",
    date: (() => {
      const d = new Date(today);
      d.setDate(d.getDate() + 2);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    })(),
    startTime: "14:00",
    endTime: "15:00"
  },
  {
    id: 4,
    title: "Calibration session",
    labId: "optics-signals",
    date: (() => {
      const d = new Date(today);
      d.setDate(d.getDate() - 3);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    })(),
    startTime: "09:00",
    endTime: "10:30"
  },
  {
    id: 5,
    title: "Data collection — spectrometers",
    labId: "optics-signals",
    date: (() => {
      const d = new Date(today);
      d.setDate(d.getDate() + 5);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    })(),
    startTime: "13:00",
    endTime: "16:00"
  },
  {
    id: 6,
    title: "Model training run",
    labId: "ml-systems",
    date: (() => {
      const d = new Date(today);
      d.setDate(d.getDate() - 1);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    })(),
    startTime: "08:00",
    endTime: "09:00"
  }
];

function getMonthGrid(year: number, month: number) {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrev = new Date(year, month, 0).getDate();
  const cells: { date: Date; isCurrentMonth: boolean }[] = [];
  for (let i = firstDay - 1; i >= 0; i--) {
    cells.push({
      date: new Date(year, month - 1, daysInPrev - i),
      isCurrentMonth: false
    });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: new Date(year, month, d), isCurrentMonth: true });
  }
  while (cells.length % 7 !== 0) {
    cells.push({
      date: new Date(year, month + 1, cells.length - daysInMonth - firstDay + 1),
      isCurrentMonth: false
    });
  }
  return cells;
}

function getWeekDates(anchor: Date) {
  const day = anchor.getDay();
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(anchor);
    d.setDate(anchor.getDate() - day + i);
    return d;
  });
}

function dateStr(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatMonthYear(year: number, month: number) {
  return new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric"
  }).format(new Date(year, month, 1));
}

export default function CalendarPage() {
  const [labs, setLabs] = useState<LabCalendar[]>(initialLabs);
  const [events] = useState<CalEvent[]>(sampleEvents);
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [anchor, setAnchor] = useState(new Date(today));

  const year = anchor.getFullYear();
  const month = anchor.getMonth();

  const visibleLabIds = new Set(labs.filter((l) => l.visible).map((l) => l.id));
  const visibleEvents = events.filter((e) => visibleLabIds.has(e.labId));

  const labColor = (labId: string) =>
    labs.find((l) => l.id === labId)?.color ?? "#64748b";

  const eventsOn = (ds: string) => visibleEvents.filter((e) => e.date === ds);

  const toggleLab = (id: string) => {
    setLabs((prev) =>
      prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l))
    );
  };

  const navPrev = () => {
    const d = new Date(anchor);
    if (viewMode === "month") d.setMonth(month - 1);
    else if (viewMode === "week") d.setDate(d.getDate() - 7);
    else d.setDate(d.getDate() - 1);
    setAnchor(d);
  };

  const navNext = () => {
    const d = new Date(anchor);
    if (viewMode === "month") d.setMonth(month + 1);
    else if (viewMode === "week") d.setDate(d.getDate() + 7);
    else d.setDate(d.getDate() + 1);
    setAnchor(d);
  };

  const goToday = () => setAnchor(new Date(today));

  const monthLabel = () => {
    if (viewMode === "month") return formatMonthYear(year, month);
    if (viewMode === "week") {
      const week = getWeekDates(anchor);
      const first = week[0];
      const last = week[6];
      if (first.getMonth() === last.getMonth())
        return formatMonthYear(first.getFullYear(), first.getMonth());
      return `${new Intl.DateTimeFormat(undefined, { month: "short" }).format(first)} – ${new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric" }).format(last)}`;
    }
    return new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric"
    }).format(anchor);
  };

  const monthGrid = getMonthGrid(year, month);
  const weekDates = getWeekDates(anchor);

  return (
    <>
    <Navigation />
    <div className="cal-root" style={{ height: "calc(100vh - 4rem)" }}>
      {/* ── Topbar ── */}
      <header className="cal-topbar">
        <div className="cal-topbar__left">
          <button type="button" className="cal-today-btn" onClick={goToday}>
            Today
          </button>
          <div className="cal-nav">
            <button type="button" className="cal-nav__btn" onClick={navPrev} aria-label="Previous">
              ‹
            </button>
            <button type="button" className="cal-nav__btn" onClick={navNext} aria-label="Next">
              ›
            </button>
          </div>
          <h1 className="cal-topbar__title">{monthLabel()}</h1>
        </div>
        <div className="cal-topbar__right">
          <div className="cal-view-toggle">
            {(["day", "week", "month"] as ViewMode[]).map((v) => (
              <button
                key={v}
                type="button"
                className={`cal-view-toggle__btn ${viewMode === v ? "cal-view-toggle__btn--active" : ""}`}
                onClick={() => setViewMode(v)}
              >
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="cal-body">
        {/* ── Sidebar ── */}
        <aside className="cal-sidebar">
          {/* Mini calendar */}
          <div className="cal-mini">
            <div className="cal-mini__head">
              <span className="cal-mini__month">
                {new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric" }).format(new Date(year, month, 1))}
              </span>
            </div>
            <div className="cal-mini__grid-head">
              {["S","M","T","W","T","F","S"].map((d, i) => (
                <span key={i} className="cal-mini__day-label">{d}</span>
              ))}
            </div>
            <div className="cal-mini__grid">
              {getMonthGrid(year, month).map((cell, i) => {
                const isToday = dateStr(cell.date) === todayStr;
                const isAnchor = dateStr(cell.date) === dateStr(anchor);
                return (
                  <button
                    key={i}
                    type="button"
                    className={`cal-mini__cell${!cell.isCurrentMonth ? " cal-mini__cell--out" : ""}${isToday ? " cal-mini__cell--today" : ""}${isAnchor && viewMode !== "month" ? " cal-mini__cell--anchor" : ""}`}
                    onClick={() => {
                      setAnchor(cell.date);
                      if (viewMode === "month") return;
                    }}
                  >
                    {cell.date.getDate()}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lab list */}
          <div className="cal-lablist">
            <div className="cal-lablist__heading">My labs</div>
            {labs.map((lab) => (
              <label key={lab.id} className="cal-lablist__item">
                <span
                  className="cal-lablist__check"
                  style={{
                    background: lab.visible ? lab.color : "transparent",
                    borderColor: lab.color
                  }}
                  onClick={() => toggleLab(lab.id)}
                  role="checkbox"
                  aria-checked={lab.visible}
                  tabIndex={0}
                >
                  {lab.visible && <span className="cal-lablist__checkmark">✓</span>}
                </span>
                <span className="cal-lablist__name">{lab.name}</span>
              </label>
            ))}
          </div>

          <div className="cal-sidebar__footer">
            <button type="button" className="cal-sync-btn">
              Sync
            </button>
          </div>
        </aside>

        {/* ── Main grid ── */}
        <main className="cal-main">

          {/* Month view */}
          {viewMode === "month" && (
            <div className="cal-month">
              <div className="cal-month__head">
                {WEEK_DAYS.map((d) => (
                  <div key={d} className="cal-month__head-cell">{d}</div>
                ))}
              </div>
              <div
                className="cal-month__body"
                style={{
                  gridTemplateRows: `repeat(${monthGrid.length / 7}, minmax(100px, 1fr))`
                }}
              >
                {monthGrid.map((cell, i) => {
                  const ds = dateStr(cell.date);
                  const dayEvents = eventsOn(ds);
                  const isToday = ds === todayStr;
                  return (
                    <div
                      key={i}
                      className={`cal-month__cell${!cell.isCurrentMonth ? " cal-month__cell--out" : ""}${isToday ? " cal-month__cell--today" : ""}`}
                      onClick={() => { setAnchor(cell.date); setViewMode("day"); }}
                    >
                      <span className="cal-month__date">{cell.date.getDate()}</span>
                      <div className="cal-month__events">
                        {dayEvents.slice(0, 3).map((ev) => (
                          <div
                            key={ev.id}
                            className="cal-event-chip"
                            style={{ background: labColor(ev.labId) }}
                          >
                            {ev.allDay ? "● " : (ev.startTime ?? "")} {ev.title}
                          </div>
                        ))}
                        {dayEvents.length > 3 && (
                          <div className="cal-event-more">+{dayEvents.length - 3} more</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Week view */}
          {viewMode === "week" && (
            <div className="cal-week">
              <div className="cal-week__head">
                <div className="cal-week__time-gutter" />
                {weekDates.map((d, i) => {
                  const isToday = dateStr(d) === todayStr;
                  return (
                    <div
                      key={i}
                      className={`cal-week__head-col${isToday ? " cal-week__head-col--today" : ""}`}
                    >
                      <span className="cal-week__head-day">{WEEK_DAYS[d.getDay()]}</span>
                      <span className={`cal-week__head-num${isToday ? " cal-week__head-num--today" : ""}`}>
                        {d.getDate()}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="cal-week__scroll">
                <div className="cal-week__body">
                  {HOURS.map((hour) => (
                    <div key={hour} className="cal-week__row">
                      <div className="cal-week__time">
                        {hour === 0 ? "" : `${hour}:00`}
                      </div>
                      {weekDates.map((d, di) => {
                        const ds = dateStr(d);
                        const slotEvents = eventsOn(ds).filter((e) => {
                          if (!e.startTime) return false;
                          return parseInt(e.startTime.split(":")[0]) === hour;
                        });
                        return (
                          <div key={di} className="cal-week__cell">
                            {slotEvents.map((ev) => (
                              <div
                                key={ev.id}
                                className="cal-event-block"
                                style={{ background: labColor(ev.labId) }}
                              >
                                <span className="cal-event-block__title">{ev.title}</span>
                                {ev.startTime && ev.endTime && (
                                  <span className="cal-event-block__time">
                                    {ev.startTime}–{ev.endTime}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Day view */}
          {viewMode === "day" && (
            <div className="cal-day">
              <div className="cal-day__head">
                <div className="cal-week__time-gutter" />
                <div className={`cal-week__head-col${dateStr(anchor) === todayStr ? " cal-week__head-col--today" : ""}`}>
                  <span className="cal-week__head-day">{WEEK_DAYS_FULL[anchor.getDay()]}</span>
                  <span className={`cal-week__head-num${dateStr(anchor) === todayStr ? " cal-week__head-num--today" : ""}`}>
                    {anchor.getDate()}
                  </span>
                </div>
              </div>
              <div className="cal-week__scroll">
                <div className="cal-day__body">
                  {HOURS.map((hour) => {
                    const ds = dateStr(anchor);
                    const slotEvents = eventsOn(ds).filter(
                      (e) => e.startTime && parseInt(e.startTime.split(":")[0]) === hour
                    );
                    return (
                      <div key={hour} className="cal-week__row">
                        <div className="cal-week__time">
                          {hour === 0 ? "" : `${hour}:00`}
                        </div>
                        <div className="cal-day__col">
                          {slotEvents.map((ev) => (
                            <div
                              key={ev.id}
                              className="cal-event-block"
                              style={{ background: labColor(ev.labId) }}
                            >
                              <span className="cal-event-block__title">{ev.title}</span>
                              {ev.startTime && ev.endTime && (
                                <span className="cal-event-block__time">
                                  {ev.startTime}–{ev.endTime}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

        </main>
      </div>
    </div>
    </>
  );
}
