'use client';

import { useEffect, useRef, useState } from 'react';
import { Search, Plus, Check, Building2, Loader2, X } from 'lucide-react';
import { listVenues, setPaperVenue } from '@/lib/api';
import type { PaperOut, VenueDetailOut, VenueOut } from '@/lib/api';
import { CreateVenueModal } from './CreateVenueModal';
import { useTheme } from 'next-themes';

type VenueSelectorProps = {
  paperId: string;
  selectedVenueId: number | null;
  onVenueSelected: (paper: PaperOut) => void;
  labId?: string;
  disabled?: boolean;
};

export function VenueSelector({ paperId, selectedVenueId, onVenueSelected, labId, disabled = false }: VenueSelectorProps) {
  const { resolvedTheme } = useTheme();
  const darkMode = resolvedTheme === 'dark';
  const modalTheme = {
    bg: darkMode ? '#0e1216' : '#f0f2f4',
    surface: darkMode ? '#13181e' : '#ffffff',
    surfaceMuted: darkMode ? 'rgba(17,23,20,0.92)' : 'rgba(255,255,255,0.92)',
    text: darkMode ? '#f3f4f6' : '#111827',
    muted: darkMode ? '#9ca3af' : '#6b7280',
    border: darkMode ? 'rgba(42,47,44,0.9)' : 'rgba(229,231,235,0.9)',
    primary: darkMode ? '#4178c0' : '#3461a4',
    secondary: '#2980b9',
    tertiary: '#3498db',
    innerBg: darkMode ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
    deepLeaf: '#1e3a5f',
    chipBgHost: darkMode ? 'rgba(65, 120, 192, 0.15)' : 'rgba(65, 120, 192, 0.08)',
    chipBgAttendee: darkMode ? 'rgba(52, 152, 219, 0.15)' : 'rgba(52, 152, 219, 0.08)',
    hoverHost: darkMode ? 'rgba(65, 120, 192, 0.08)' : 'rgba(52, 152, 219, 0.05)',
    hoverAttendee: darkMode ? 'rgba(52, 152, 219, 0.12)' : 'rgba(52, 152, 219, 0.05)',
    danger: '#ef4444',
  };
  const [query, setQuery] = useState('');
  const [venues, setVenues] = useState<VenueOut[]>([]);
  const [filtered, setFiltered] = useState<VenueOut[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCreateInline, setShowCreateInline] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedVenue = venues.find(v => v.id === selectedVenueId) ?? null;

  useEffect(() => {
    listVenues(labId).then(setVenues).catch(() => {});
  }, [labId]);

  useEffect(() => {
    if (!query.trim()) {
      setFiltered(venues.slice(0, 6));
    } else {
      const q = query.toLowerCase();
      setFiltered(venues.filter(v => v.name.toLowerCase().includes(q) || v.slug.toLowerCase().includes(q)).slice(0, 6));
    }
  }, [query, venues]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSelect = async (venue: VenueOut) => {
    setSaving(true);
    setError(null);
    try {
      const updated = await setPaperVenue(paperId, venue.id);
      onVenueSelected(updated);
      setOpen(false);
      setQuery('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set venue');
    } finally {
      setSaving(false);
    }
  };

  const handleVenueCreated = async (created: VenueDetailOut) => {
    setShowCreateInline(false);
    setLoading(true);
    try {
      const updated = await listVenues(labId);
      setVenues(updated);
      const paper = await setPaperVenue(paperId, created.id);
      onVenueSelected(paper);
    } catch {
      // refresh failed silently
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div ref={containerRef} className="relative w-full">
        {selectedVenue ? (
          <div className="flex items-center gap-2 p-2.5 rounded-xl border border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-900/20">
            <Building2 size={13} className="text-violet-600 dark:text-violet-400 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-violet-800 dark:text-violet-200 truncate">{selectedVenue.name}</p>
              <p className="text-[10px] text-violet-500 dark:text-violet-400">{selectedVenue.slug}</p>
            </div>
            <button
              onClick={() => !disabled && setOpen(true)}
              disabled={disabled}
              className="text-[10px] text-violet-500 hover:text-violet-700 dark:hover:text-violet-300 transition flex-shrink-0"
            >
              {disabled ? 'Locked' : 'Change'}
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            <button
              onClick={() => !disabled && setOpen(true)}
              disabled={disabled}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-violet-300 dark:border-violet-700 text-violet-500 dark:text-violet-400 text-xs hover:bg-violet-50 dark:hover:bg-violet-900/20 transition"
            >
              <Search size={12} />
              {disabled ? 'Venue locked for this round' : 'Search venue…'}
            </button>
            {disabled && selectedVenue && (
              <div className="rounded-lg border border-violet-200/80 bg-violet-50/60 px-3 py-2 dark:border-violet-800/80 dark:bg-violet-950/20">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-violet-500 dark:text-violet-400">
                  Selected Venue
                </p>
                <p className="mt-0.5 text-xs font-medium text-violet-800 dark:text-violet-200">
                  {selectedVenue.name}
                </p>
                <p className="text-[10px] text-violet-500 dark:text-violet-400">
                  {selectedVenue.slug}
                </p>
              </div>
            )}
          </div>
        )}

        {open && (
          <div className="absolute top-full mt-1 left-0 right-0 z-50 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-lg overflow-hidden">
            <div className="flex items-center gap-2 px-3 py-2 border-b border-neutral-100 dark:border-neutral-800">
              <Search size={12} className="text-neutral-400 flex-shrink-0" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search venues…"
                className="flex-1 text-xs bg-transparent outline-none text-neutral-900 dark:text-white placeholder-neutral-400"
              />
              {query && (
                <button onClick={() => setQuery('')} className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300">
                  <X size={12} />
                </button>
              )}
            </div>

            <div className="max-h-48 overflow-y-auto">
              {filtered.length === 0 && (
                <p className="text-xs text-neutral-400 text-center py-4">No venues found</p>
              )}
              {filtered.map(venue => (
                <button
                  key={venue.id}
                  onClick={() => handleSelect(venue)}
                  disabled={saving}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition text-left"
                >
                  <Building2 size={12} className="text-violet-500 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-neutral-900 dark:text-white truncate">{venue.name}</p>
                    <p className="text-[10px] text-neutral-400">{venue.slug}</p>
                  </div>
                  {venue.id === selectedVenueId && <Check size={12} className="text-violet-500 flex-shrink-0" />}
                  {saving && venue.id === selectedVenueId && <Loader2 size={12} className="animate-spin text-violet-400 flex-shrink-0" />}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && <p className="text-[10px] text-red-500 mt-1">{error}</p>}
        {loading && <p className="text-[10px] text-neutral-400 mt-1 flex items-center gap-1"><Loader2 size={10} className="animate-spin" /> Refreshing…</p>}
      </div>

      {!disabled && (
        <>
          <button
            onClick={() => { setOpen(false); setShowCreateInline((prev) => !prev); }}
            className={`mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition ${
              showCreateInline
                ? 'border border-neutral-200 dark:border-neutral-700 text-neutral-500 hover:bg-neutral-50 dark:text-neutral-300 dark:hover:bg-neutral-900/20'
                : 'border border-dashed border-violet-300 dark:border-violet-700 text-violet-600 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-violet-900/20'
            }`}
          >
            <Plus size={12} />
            {showCreateInline ? 'Close venue creation' : 'Create new venue'}
          </button>

          {showCreateInline && (
        <div className="mt-2 rounded-xl border border-neutral-200 bg-white/70 p-0 dark:border-neutral-800 dark:bg-neutral-900/50">
          <CreateVenueModal
            open
            inline
            theme={modalTheme}
            labId={labId}
            initialName=""
            initialDescription=""
            onClose={() => setShowCreateInline(false)}
            onCreated={handleVenueCreated}
          />
        </div>
          )}
        </>
      )}
    </>
  );
}
