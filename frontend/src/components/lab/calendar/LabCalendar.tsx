'use client';

import { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Plus, X, Trash2, Pencil, Check, CalendarDays } from 'lucide-react';
import { getCalendarEvents, createCalendarEvent, deleteCalendarEvent, updateCalendarEventDate } from '@/lib/api';
import type { CalendarEvent } from '@/lib/api';

// ─── Occasion system ────────────────────────────────────────────────────────
type OccasionType = CalendarEvent['type'];

const OCCASIONS: { type: OccasionType; label: string; color: string; emoji: string }[] = [
  { type: 'paper_deadline',  label: 'Paper Deadline',  color: '#ef4444', emoji: '📄' },
  { type: 'review_deadline', label: 'Review Deadline', color: '#f97316', emoji: '🔍' },
  { type: 'conference',      label: 'Conference',      color: '#3b82f6', emoji: '🎤' },
  { type: 'meeting',         label: 'Meeting',         color: '#22c55e', emoji: '💬' },
  { type: 'workshop',        label: 'Workshop',        color: '#8b5cf6', emoji: '🛠' },
  { type: 'other',           label: 'Other',           color: '#64748b', emoji: '📌' },
];

const oColor = (t: OccasionType) => OCCASIONS.find(o => o.type === t)?.color ?? '#64748b';
const oLabel = (t: OccasionType) => OCCASIONS.find(o => o.type === t)?.label ?? t;
const oEmoji = (t: OccasionType) => OCCASIONS.find(o => o.type === t)?.emoji ?? '●';

// ─── Types ───────────────────────────────────────────────────────────────────
type ViewMode = 'month' | 'week' | 'day';

type Props = {
  role: 'host' | 'reviewer';
  reviewerId?: string;
  theme: any;
  darkMode: boolean;
  focusVersion?: number;
};

// ─── Constants ────────────────────────────────────────────────────────────────
const DAYS_SHORT  = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_FULL   = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS      = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MONTHS_SHORT= ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

// ─── Utils ────────────────────────────────────────────────────────────────────
function toDateStr(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function buildMonthGrid(year: number, month: number) {
  const first = new Date(year, month, 1);
  const last  = new Date(year, month + 1, 0);
  const cells: { date: Date; isCurrentMonth: boolean }[] = [];
  for (let i = 0; i < first.getDay(); i++)
    cells.push({ date: new Date(year, month, -first.getDay()+i+1), isCurrentMonth: false });
  for (let d = 1; d <= last.getDate(); d++)
    cells.push({ date: new Date(year, month, d), isCurrentMonth: true });
  const rem = 42 - cells.length;
  for (let i = 1; i <= rem; i++)
    cells.push({ date: new Date(year, month+1, i), isCurrentMonth: false });
  return cells;
}

function getWeekDates(anchor: Date): Date[] {
  const day = anchor.getDay();
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(anchor);
    d.setDate(anchor.getDate() - day + i);
    return d;
  });
}

// ─── AddEventForm (shared) ────────────────────────────────────────────────────
function AddEventForm({
  newTitle, setNewTitle, newDate, setNewDate, newType, setNewType,
  newDesc, setNewDesc, addLoading, onAdd, onCancel, theme, darkMode, compact
}: {
  newTitle: string; setNewTitle: (v: string) => void;
  newDate: string;  setNewDate:  (v: string) => void;
  newType: OccasionType; setNewType: (v: OccasionType) => void;
  newDesc: string;  setNewDesc:  (v: string) => void;
  addLoading: boolean; onAdd: () => void; onCancel: () => void;
  theme: any; darkMode: boolean; compact?: boolean;
}) {
  return (
    <div className="rounded-xl border flex flex-col gap-2.5" style={{
      borderColor: theme.border, backgroundColor: theme.bg,
      padding: compact ? '12px' : '16px',
    }}>
      {!compact && <p className="text-xs font-semibold" style={{ color: theme.text }}>New Event</p>}
      <input
        value={newTitle} onChange={e => setNewTitle(e.target.value)}
        placeholder="Event title..."
        autoFocus
        className="w-full bg-transparent border-b pb-1.5 outline-none transition"
        style={{ fontSize: compact ? '11px' : '13px', borderColor: theme.border, color: theme.text }}
      />
      <input
        type="date" value={newDate} onChange={e => setNewDate(e.target.value)}
        className="w-full bg-transparent outline-none text-xs"
        style={{ color: theme.text, colorScheme: darkMode ? 'dark' : 'light' }}
      />
      <div className={`grid gap-1 ${compact ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {OCCASIONS.map(occ => (
          <button key={occ.type} type="button" onClick={() => setNewType(occ.type)}
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-medium transition"
            style={{
              backgroundColor: newType === occ.type ? occ.color+'20' : theme.surface,
              color: newType === occ.type ? occ.color : theme.muted,
              border: `1px solid ${newType === occ.type ? occ.color+'50' : theme.border}`,
            }}>
            {occ.emoji} <span className="truncate">{occ.label}</span>
          </button>
        ))}
      </div>
      <textarea
        value={newDesc} onChange={e => setNewDesc(e.target.value)}
        placeholder="Description (optional)..."
        rows={2}
        className="w-full text-xs bg-transparent outline-none resize-none leading-relaxed"
        style={{ color: theme.muted }}
      />
      <div className="flex gap-2">
        <button
          onClick={onAdd} disabled={addLoading || !newTitle.trim()}
          className="flex-1 text-xs font-semibold py-1.5 rounded-xl text-white hover:opacity-90 transition disabled:opacity-50"
          style={{ backgroundColor: oColor(newType) }}
        >{addLoading ? 'Adding...' : 'Add Event'}</button>
        <button onClick={onCancel}
          className="flex-1 text-xs py-1.5 rounded-xl transition"
          style={{ backgroundColor: theme.border, color: theme.muted }}>Cancel</button>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export function LabCalendar({ role, reviewerId, theme, darkMode, focusVersion }: Props) {
  const todayFull = new Date();
  const todayStr  = toDateStr(todayFull);

  const [viewMode,    setViewMode]    = useState<ViewMode>('month');
  const [anchor,      setAnchor]      = useState(new Date(todayFull));
  const [events,      setEvents]      = useState<CalendarEvent[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [expandedEv,  setExpandedEv]  = useState<string | null>(null);
  const [editingEv,   setEditingEv]   = useState<string | null>(null);
  const [editDate,    setEditDate]    = useState('');
  const [editLoading, setEditLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle,    setNewTitle]    = useState('');
  const [newDate,     setNewDate]     = useState('');
  const [newType,     setNewType]     = useState<OccasionType>('meeting');
  const [newDesc,     setNewDesc]     = useState('');
  const [addLoading,  setAddLoading]  = useState(false);

  // Reset to today's month on tab re-focus (without remounting)
  useEffect(() => {
    setAnchor(new Date(todayFull));
    setViewMode('month');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusVersion]);

  // Fetch events from backend
  const fetchEvents = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getCalendarEvents(role === 'reviewer' ? reviewerId : undefined);
      setEvents(data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, [role, reviewerId]);

  useEffect(() => { fetchEvents(); }, [fetchEvents]);

  const year  = anchor.getFullYear();
  const month = anchor.getMonth();

  const eventsOn = (ds: string) => events.filter(e => e.date === ds);

  // --- Navigation ---
  const navPrev = () => {
    const d = new Date(anchor);
    if (viewMode === 'month') d.setMonth(month - 1);
    else if (viewMode === 'week') d.setDate(d.getDate() - 7);
    else d.setDate(d.getDate() - 1);
    setAnchor(d);
  };
  const navNext = () => {
    const d = new Date(anchor);
    if (viewMode === 'month') d.setMonth(month + 1);
    else if (viewMode === 'week') d.setDate(d.getDate() + 7);
    else d.setDate(d.getDate() + 1);
    setAnchor(d);
  };
  const goToday = () => { setAnchor(new Date(todayFull)); setSelectedDay(todayStr); };

  // Switch view mode — when going to week/day, jump to 1st of current month
  const switchView = (v: ViewMode) => {
    if (v !== viewMode && (v === 'week' || v === 'day')) {
      setAnchor(new Date(year, month, 1));
    }
    setShowAddForm(false);
    setViewMode(v);
  };

  const headerLabel = () => {
    if (viewMode === 'month') return `${MONTHS[month]} ${year}`;
    if (viewMode === 'week') {
      const wk = getWeekDates(anchor);
      if (wk[0].getMonth() === wk[6].getMonth()) return `${MONTHS[wk[0].getMonth()]} ${wk[0].getFullYear()}`;
      return `${MONTHS_SHORT[wk[0].getMonth()]} – ${MONTHS_SHORT[wk[6].getMonth()]} ${wk[6].getFullYear()}`;
    }
    return `${DAYS_FULL[anchor.getDay()]}, ${MONTHS[month]} ${anchor.getDate()}, ${year}`;
  };

  const openDay = (ds: string) => {
    setSelectedDay(ds);
    setNewDate(ds);
    setShowAddForm(false);
    setExpandedEv(null);
    setEditingEv(null);
  };

  // --- CRUD ---
  const handleAdd = async () => {
    if (!newTitle.trim() || !newDate) return;
    setAddLoading(true);
    try {
      const occ = OCCASIONS.find(o => o.type === newType)!;
      const created = await createCalendarEvent({
        title: newTitle.trim(), date: newDate,
        type: newType as 'paper_deadline' | 'review_deadline' | 'custom',
        color: occ.color,
        reviewer_id: role === 'reviewer' ? reviewerId : undefined,
        description: newDesc.trim() || undefined,
      });
      setEvents(prev => [...prev, created]);
      setShowAddForm(false); setNewTitle(''); setNewDesc('');
    } catch (e) { console.error(e); }
    finally { setAddLoading(false); }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteCalendarEvent(id);
      setEvents(prev => prev.filter(ev => ev.id !== id));
      setExpandedEv(null); setEditingEv(null);
    } catch (e) { console.error(e); }
  };

  const handleSaveDate = async (id: string) => {
    if (!editDate) return;
    setEditLoading(true);
    try {
      const updated = await updateCalendarEventDate(id, editDate);
      setEvents(prev => prev.map(ev => ev.id === id ? updated : ev));
      setEditingEv(null);
      const [y, m] = editDate.split('-').map(Number);
      setAnchor(new Date(y, m - 1, 1));
      setSelectedDay(editDate);
    } catch (e) { console.error(e); }
    finally { setEditLoading(false); }
  };

  const selectedDayEvents = selectedDay ? eventsOn(selectedDay) : [];

  // --- Shared event chip ---
  const EventChip = ({ ev, onClick }: { ev: CalendarEvent; onClick: () => void }) => {
    const color = oColor(ev.type);
    return (
      <div
        onClick={e => { e.stopPropagation(); onClick(); }}
        className="flex items-center px-1.5 py-[2px] rounded text-[9px] font-semibold truncate cursor-pointer hover:opacity-75 transition-opacity"
        style={{ backgroundColor: color+'1a', color, borderLeft: `2px solid ${color}` }}
        title={ev.title}
      >{ev.title}</div>
    );
  };

  // --- Month view ---
  const MonthGrid = () => {
    const grid = buildMonthGrid(year, month);
    return (
      <div className="grid grid-cols-7 flex-1 rounded-2xl overflow-hidden border" style={{ borderColor: theme.border }}>
        {grid.map((cell, i) => {
          const ds = toDateStr(cell.date);
          const dayEvs = eventsOn(ds);
          const isToday = ds === todayStr;
          const isSel   = selectedDay === ds;
          const isWE    = cell.date.getDay() === 0 || cell.date.getDay() === 6;
          return (
            <div key={i} onClick={() => openDay(ds)}
              className="border-r border-b p-1.5 cursor-pointer transition-colors min-h-[86px] flex flex-col gap-0.5"
              style={{
                borderColor: theme.border,
                backgroundColor: isSel
                  ? (darkMode ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)')
                  : !cell.isCurrentMonth ? (darkMode ? 'rgba(0,0,0,0.25)' : 'rgba(0,0,0,0.02)')
                  : isWE ? (darkMode ? 'rgba(255,255,255,0.01)' : 'rgba(0,0,0,0.008)')
                  : theme.surface,
              }}>
              <div className="flex justify-end">
                <span className="text-[11px] w-5 h-5 flex items-center justify-center rounded-full font-medium"
                  style={{
                    backgroundColor: isToday ? theme.primary : isSel ? theme.primary+'20' : undefined,
                    color: isToday ? '#fff' : cell.isCurrentMonth ? theme.text : theme.muted,
                    opacity: cell.isCurrentMonth ? 1 : 0.35,
                    fontWeight: isToday ? 700 : undefined,
                  }}>{cell.date.getDate()}</span>
              </div>
              {dayEvs.slice(0,3).map(ev => (
                <EventChip key={ev.id} ev={ev} onClick={() => { openDay(ds); setExpandedEv(ev.id); }} />
              ))}
              {dayEvs.length > 3 && (
                <span className="text-[9px] pl-1.5 font-medium" style={{ color: theme.muted }}>+{dayEvs.length - 3} more</span>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  // --- Week view ---
  const WeekGrid = () => {
    const week = getWeekDates(anchor);
    return (
      <div className="flex-1 flex flex-col rounded-2xl overflow-hidden border" style={{ borderColor: theme.border }}>
        <div className="grid grid-cols-7 border-b" style={{ borderColor: theme.border }}>
          {week.map((d, i) => {
            const ds = toDateStr(d);
            const isToday = ds === todayStr;
            return (
              <div key={i} onClick={() => openDay(ds)}
                className="flex flex-col items-center py-2 cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800/30 transition-colors border-r last:border-r-0"
                style={{ borderColor: theme.border }}>
                <span className="text-[9px] font-semibold uppercase tracking-wider" style={{ color: theme.muted }}>{DAYS_SHORT[d.getDay()]}</span>
                <span className="text-sm font-semibold w-7 h-7 flex items-center justify-center rounded-full mt-0.5"
                  style={{
                    backgroundColor: isToday ? theme.primary : undefined,
                    color: isToday ? '#fff' : ds === selectedDay ? theme.primary : theme.text,
                  }}>{d.getDate()}</span>
              </div>
            );
          })}
        </div>
        <div className="flex-1 grid grid-cols-7" style={{ backgroundColor: theme.surface }}>
          {week.map((d, i) => {
            const ds = toDateStr(d);
            const dayEvs = eventsOn(ds);
            return (
              <div key={i} onClick={() => openDay(ds)}
                className="border-r last:border-r-0 p-1.5 flex flex-col gap-1 cursor-pointer transition-colors overflow-y-auto"
                style={{
                  borderColor: theme.border,
                  backgroundColor: selectedDay === ds ? (darkMode ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)') : undefined,
                  maxHeight: '420px',
                }}>
                {dayEvs.map(ev => (
                  <EventChip key={ev.id} ev={ev} onClick={() => { openDay(ds); setExpandedEv(ev.id); }} />
                ))}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // --- Day view ---
  const DayView = () => {
    const ds = toDateStr(anchor);
    const dayEvs = eventsOn(ds);
    return (
      <div className="flex-1 rounded-2xl overflow-hidden border flex flex-col" style={{ borderColor: theme.border, backgroundColor: theme.surface }}>
        <div className="flex items-center gap-3 px-5 py-3 border-b" style={{ borderColor: theme.border }}>
          <div className="w-10 h-10 rounded-full flex items-center justify-center text-lg font-bold flex-shrink-0"
            style={{ backgroundColor: ds === todayStr ? theme.primary : theme.bg, color: ds === todayStr ? '#fff' : theme.text }}>
            {anchor.getDate()}
          </div>
          <div>
            <p className="text-sm font-semibold" style={{ color: theme.text }}>{DAYS_FULL[anchor.getDay()]}</p>
            <p className="text-xs" style={{ color: theme.muted }}>{MONTHS[month]} {year}</p>
          </div>
          <span className="ml-auto text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: theme.bg, color: theme.muted }}>
            {dayEvs.length} event{dayEvs.length !== 1 ? 's' : ''}
          </span>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-2">

          {/* Empty state */}
          {dayEvs.length === 0 && !showAddForm && (
            <div className="text-center py-12">
              <CalendarDays size={32} className="mx-auto mb-2 opacity-15" style={{ color: theme.muted }} />
              <p className="text-xs" style={{ color: theme.muted }}>No events on this day</p>
              <button
                onClick={() => { setSelectedDay(ds); setNewDate(ds); setShowAddForm(true); }}
                className="mt-3 text-xs font-medium px-4 py-1.5 rounded-lg transition hover:opacity-80"
                style={{ backgroundColor: theme.primary+'15', color: theme.primary }}>
                + Add event
              </button>
            </div>
          )}

          {/* Events */}
          {dayEvs.map(ev => {
            const color = oColor(ev.type);
            const isExp = expandedEv === ev.id;
            const isEdt = editingEv === ev.id;
            return (
              <div key={ev.id}
                onClick={() => { setExpandedEv(isExp ? null : ev.id); setEditingEv(null); }}
                className="rounded-xl p-3 cursor-pointer transition-all"
                style={{ backgroundColor: color+'12', border: `1px solid ${color}25` }}>
                <div className="flex items-center gap-2">
                  <span className="text-base">{oEmoji(ev.type)}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold" style={{ color }}>{ev.title}</p>
                    <p className="text-[10px]" style={{ color: theme.muted }}>{oLabel(ev.type)}</p>
                  </div>
                  <button onClick={e => handleDelete(ev.id, e)} className="text-red-400 hover:text-red-500 transition p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20">
                    <Trash2 size={12} />
                  </button>
                </div>
                {isExp && ev.description && (
                  <p className="text-xs mt-2 leading-relaxed" style={{ color: theme.muted }}>{ev.description}</p>
                )}
                {isExp && (
                  isEdt ? (
                    <div className="flex items-center gap-2 mt-2">
                      <input type="date" value={editDate} onChange={e => setEditDate(e.target.value)}
                        className="flex-1 text-xs bg-transparent border rounded-lg px-2 py-1 outline-none"
                        style={{ borderColor: theme.border, color: theme.text, colorScheme: darkMode ? 'dark' : 'light' }} />
                      <button onClick={() => handleSaveDate(ev.id)} disabled={editLoading}
                        className="text-emerald-500 p-1 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition">
                        <Check size={12} />
                      </button>
                      <button onClick={e => { e.stopPropagation(); setEditingEv(null); }}
                        className="p-1 rounded-lg transition" style={{ color: theme.muted }}>
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <button onClick={e => { e.stopPropagation(); setEditingEv(ev.id); setEditDate(ev.date); }}
                      className="flex items-center gap-1 mt-2 text-xs px-2 py-1 rounded-lg transition"
                      style={{ backgroundColor: theme.bg, color: theme.muted }}>
                      <Pencil size={9} /> Change date
                    </button>
                  )
                )}
              </div>
            );
          })}

          {/* Add button */}
          {dayEvs.length > 0 && !showAddForm && (
            <button
              onClick={() => { setSelectedDay(ds); setNewDate(ds); setShowAddForm(true); }}
              className="mt-1 flex items-center justify-center gap-1.5 text-xs font-medium py-2 rounded-xl transition hover:opacity-80"
              style={{ backgroundColor: theme.primary+'15', color: theme.primary, border: `1px solid ${theme.primary}30` }}>
              <Plus size={12} /> Add Event
            </button>
          )}

          {/* Inline add form */}
          {showAddForm && (
            <AddEventForm
              newTitle={newTitle} setNewTitle={setNewTitle}
              newDate={newDate}   setNewDate={setNewDate}
              newType={newType}   setNewType={setNewType}
              newDesc={newDesc}   setNewDesc={setNewDesc}
              addLoading={addLoading}
              onAdd={handleAdd}
              onCancel={() => setShowAddForm(false)}
              theme={theme} darkMode={darkMode}
            />
          )}
        </div>
      </div>
    );
  };

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="flex gap-5 h-full min-h-[600px]">

      {/* Main calendar area */}
      <div className="flex-1 flex flex-col min-w-0 gap-3">

        {/* Top navigation */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex">
              <button onClick={navPrev}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition">
                <ChevronLeft size={15} />
              </button>
              <button onClick={navNext}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition">
                <ChevronRight size={15} />
              </button>
            </div>
            <h2 className="text-sm font-semibold ml-1" style={{ color: theme.text }}>{headerLabel()}</h2>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={goToday}
              className="text-[11px] font-medium px-3 py-1.5 rounded-lg border transition"
              style={{ borderColor: theme.border, color: theme.muted, backgroundColor: theme.surface }}>
              Today
            </button>
            <div className="flex rounded-lg overflow-hidden border" style={{ borderColor: theme.border }}>
              {(['day','week','month'] as ViewMode[]).map(v => (
                <button key={v} onClick={() => switchView(v)}
                  className="text-[11px] px-3 py-1.5 font-medium capitalize transition"
                  style={{
                    backgroundColor: viewMode === v ? theme.primary : theme.surface,
                    color: viewMode === v ? '#fff' : theme.muted,
                  }}>{v}</button>
              ))}
            </div>
          </div>
        </div>

        {/* Day-of-week header row (month + week only) */}
        {viewMode !== 'day' && (
          <div className="grid grid-cols-7">
            {DAYS_SHORT.map(d => (
              <div key={d} className="text-center text-[10px] font-semibold uppercase tracking-widest py-1" style={{ color: theme.muted }}>
                {d}
              </div>
            ))}
          </div>
        )}

        {/* Calendar view */}
        {loading ? (
          <div className="flex-1 flex items-center justify-center" style={{ color: theme.muted }}>
            <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
          </div>
        ) : viewMode === 'month' ? <MonthGrid />
          : viewMode === 'week'  ? <WeekGrid />
          : <DayView />
        }

        {/* Legend */}
        {viewMode !== 'day' && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 border-t" style={{ borderColor: theme.border }}>
            {OCCASIONS.map(({ type, label, color }) => (
              <div key={type} className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ backgroundColor: color }} />
                <span className="text-[10px]" style={{ color: theme.muted }}>{label}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Side panel (month + week only) */}
      {viewMode !== 'day' && selectedDay && (
        <div className="w-64 flex-shrink-0 rounded-2xl border flex flex-col overflow-hidden"
          style={{ backgroundColor: theme.surface, borderColor: theme.border }}>

          {/* Header */}
          <div className="flex items-start justify-between px-4 py-3 border-b flex-shrink-0" style={{ borderColor: theme.border }}>
            <div>
              <p className="text-[11px] font-semibold" style={{ color: theme.text }}>
                {new Date(selectedDay+'T00:00:00').toLocaleDateString('en-US', { weekday: 'long' })}
              </p>
              <p className="text-[10px]" style={{ color: theme.muted }}>
                {new Date(selectedDay+'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
              </p>
            </div>
            <button onClick={() => setSelectedDay(null)} className="mt-0.5 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 transition">
              <X size={13} />
            </button>
          </div>

          {/* Events */}
          <div className="flex-1 overflow-y-auto px-3 py-3 flex flex-col gap-2">
            {selectedDayEvents.length === 0 && !showAddForm && (
              <div className="text-center py-8">
                <CalendarDays size={24} className="mx-auto mb-2 opacity-20" style={{ color: theme.muted }} />
                <p className="text-[11px]" style={{ color: theme.muted }}>No events on this day</p>
              </div>
            )}

            {selectedDayEvents.map(ev => {
              const color = oColor(ev.type);
              const isExp = expandedEv === ev.id;
              const isEdt = editingEv === ev.id;
              return (
                <div key={ev.id} className="rounded-xl overflow-hidden transition-all" style={{ border: `1px solid ${color}25` }}>
                  <div className="flex items-start gap-2 p-2.5 cursor-pointer" style={{ backgroundColor: color+'10' }}
                    onClick={() => { setExpandedEv(isExp ? null : ev.id); setEditingEv(null); }}>
                    <span className="flex-shrink-0 text-sm mt-0.5 leading-none">{oEmoji(ev.type)}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] font-semibold leading-snug truncate" style={{ color }}>{ev.title}</p>
                      <p className="text-[9px] mt-0.5 font-medium" style={{ color: theme.muted }}>{oLabel(ev.type)}</p>
                    </div>
                  </div>
                  {isExp && (
                    <div className="px-2.5 pb-2.5 pt-1.5 flex flex-col gap-2" style={{ backgroundColor: color+'06' }}>
                      {ev.description && <p className="text-[10px] leading-relaxed" style={{ color: theme.muted }}>{ev.description}</p>}
                      {isEdt ? (
                        <div className="flex items-center gap-1.5">
                          <input type="date" value={editDate} onChange={e => setEditDate(e.target.value)}
                            className="flex-1 text-[10px] bg-transparent border rounded-lg px-2 py-1 outline-none"
                            style={{ borderColor: theme.border, color: theme.text, colorScheme: darkMode ? 'dark' : 'light' }} />
                          <button onClick={() => handleSaveDate(ev.id)} disabled={editLoading}
                            className="w-6 h-6 flex items-center justify-center rounded-lg text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition">
                            <Check size={11} />
                          </button>
                          <button onClick={e => { e.stopPropagation(); setEditingEv(null); }}
                            className="w-6 h-6 flex items-center justify-center rounded-lg transition" style={{ color: theme.muted }}>
                            <X size={11} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button onClick={e => { e.stopPropagation(); setEditingEv(ev.id); setEditDate(ev.date); }}
                            className="flex items-center gap-1 text-[10px] px-2 py-1 rounded-lg transition"
                            style={{ backgroundColor: theme.bg, color: theme.muted }}>
                            <Pencil size={9} /> Change date
                          </button>
                          <button onClick={e => handleDelete(ev.id, e)}
                            className="ml-auto w-6 h-6 flex items-center justify-center rounded-lg text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition">
                            <Trash2 size={10} />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {showAddForm && (
              <AddEventForm
                newTitle={newTitle} setNewTitle={setNewTitle}
                newDate={newDate}   setNewDate={setNewDate}
                newType={newType}   setNewType={setNewType}
                newDesc={newDesc}   setNewDesc={setNewDesc}
                addLoading={addLoading}
                onAdd={handleAdd}
                onCancel={() => setShowAddForm(false)}
                theme={theme} darkMode={darkMode} compact
              />
            )}
          </div>

          {!showAddForm && (
            <div className="px-3 py-3 border-t flex-shrink-0" style={{ borderColor: theme.border }}>
              <button onClick={() => { setShowAddForm(true); setExpandedEv(null); }}
                className="w-full flex items-center justify-center gap-1.5 text-xs font-medium py-2 rounded-xl transition hover:opacity-80"
                style={{ backgroundColor: theme.primary+'15', color: theme.primary, border: `1px solid ${theme.primary}30` }}>
                <Plus size={12} /> Add Event
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
