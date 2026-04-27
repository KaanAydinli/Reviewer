'use client';

import { useState, useEffect, useMemo } from 'react';
import { Plus, Search } from 'lucide-react';
import { listVenues } from '@/lib/api';
import type { VenueOut, TemplateExtractOut } from '@/lib/api';
import { VenueCard } from './VenueCard';
import { VenueDetailPanel } from './VenueDetailPanel';
import { TemplateExtractPanel } from './TemplateExtractPanel';
import { CreateVenueModal } from './CreateVenueModal';
import { TemplatesTab } from './TemplatesTab';

type Tab = 'venues' | 'templates';

type Props = {
  theme: any;
  labId?: number;
};

export function VenuesSection({ theme, labId }: Props) {
  const [tab, setTab] = useState<Tab>('venues');
  const [search, setSearch] = useState('');
  const [venues, setVenues] = useState<VenueOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedVenueId, setSelectedVenueId] = useState<number | null>(null);
  const [extractPanel, setExtractPanel] = useState<TemplateExtractOut | null>(null);
  const [showCreateVenue, setShowCreateVenue] = useState(false);

  useEffect(() => {
    listVenues()
      .then(setVenues)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(
    () => venues.filter((v) => v.name.toLowerCase().includes(search.toLowerCase())),
    [venues, search]
  );

  const tabStyle = (t: Tab) => ({
    color: tab === t ? theme.primary : theme.muted,
    borderBottom: tab === t ? `2px solid ${theme.primary}` : '2px solid transparent',
  });

  return (
    <>
      {/* Tab switcher */}
      <div className="flex gap-6 mb-6" style={{ borderBottom: `1px solid ${theme.border}` }}>
        {(['venues', 'templates'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className="pb-2.5 text-sm font-semibold capitalize transition-colors"
            style={tabStyle(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Templates tab */}
      {tab === 'templates' && <TemplatesTab theme={theme} />}

      {/* Venues tab */}
      {tab === 'venues' && (
        <>
          <div className="flex items-center justify-between mb-5">
            <div className="relative flex-1 max-w-sm">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: theme.muted }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search venues…"
                className="w-full rounded-xl border pl-8 pr-3 py-2 text-sm focus:outline-none"
                style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text }}
              />
            </div>

            <button
              onClick={() => setShowCreateVenue(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all hover:opacity-80 active:scale-95 ml-3"
              style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}
            >
              <Plus size={13} />
              Add venue
            </button>
          </div>

          {error && <p className="text-sm text-red-500 mb-4">{error}</p>}

          {loading ? (
            <div className="flex items-center justify-center py-16" style={{ color: theme.muted }}>
              <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin mr-3" />
              <span className="text-sm">Loading…</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm" style={{ color: theme.muted }}>
              {search ? 'No venues match your search.' : 'No venues yet. Add one above.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filtered.map((v) => (
                <VenueCard key={v.id} venue={v} onClick={() => setSelectedVenueId(v.id)} theme={theme} />
              ))}
            </div>
          )}

          <CreateVenueModal
            open={showCreateVenue}
            theme={theme}
            labId={labId}
            onClose={() => setShowCreateVenue(false)}
            onCreated={(v) => { setVenues((prev) => [v, ...prev]); setShowCreateVenue(false); }}
            onExtracted={setExtractPanel}
          />
        </>
      )}

      <VenueDetailPanel venueId={selectedVenueId} onClose={() => setSelectedVenueId(null)} theme={theme} />

      <TemplateExtractPanel
        extract={extractPanel}
        onClose={() => setExtractPanel(null)}
        onVenueCreated={(v) => { setVenues((prev) => [v, ...prev]); setExtractPanel(null); }}
        theme={theme}
      />
    </>
  );
}
