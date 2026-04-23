'use client';

import { useState, useEffect, useMemo } from 'react';
import { Plus, Search } from 'lucide-react';
import { listVenues, listTemplates, extractTemplate } from '@/lib/api';
import type { VenueOut, TemplateOut, TemplateExtractOut } from '@/lib/api';
import { VenueCard } from './VenueCard';
import { TemplateCard } from './TemplateCard';
import { VenueDetailPanel } from './VenueDetailPanel';
import { TemplateExtractPanel } from './TemplateExtractPanel';
import { CreateVenueModal } from './CreateVenueModal';
import { CreateTemplateModal } from './CreateTemplateModal';

type Tab = 'venues' | 'templates';

type Props = {
  theme: any;
  labId?: number;
};

export function VenuesSection({ theme, labId }: Props) {
  const [activeTab, setActiveTab] = useState<Tab>('venues');
  const [search, setSearch] = useState('');
  const [venues, setVenues] = useState<VenueOut[]>([]);
  const [templates, setTemplates] = useState<TemplateOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedVenueId, setSelectedVenueId] = useState<number | null>(null);
  const [extractPanel, setExtractPanel] = useState<TemplateExtractOut | null>(null);
  const [extractingId, setExtractingId] = useState<number | null>(null);
  const [extractError, setExtractError] = useState('');

  const [showCreateVenue, setShowCreateVenue] = useState(false);
  const [showCreateTemplate, setShowCreateTemplate] = useState(false);

  useEffect(() => {
    Promise.all([listVenues(), listTemplates()])
      .then(([v, t]) => { setVenues(v); setTemplates(t); })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, []);

  const filteredVenues = useMemo(
    () => venues.filter((v) =>
      v.name.toLowerCase().includes(search.toLowerCase()) ||
      v.slug.toLowerCase().includes(search.toLowerCase())
    ),
    [venues, search]
  );

  const filteredTemplates = useMemo(
    () => templates.filter((t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.slug.toLowerCase().includes(search.toLowerCase())
    ),
    [templates, search]
  );

  const handleExtract = async (id: number) => {
    setExtractingId(id);
    setExtractError('');
    try {
      const result = await extractTemplate(id);
      setExtractPanel(result);
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Extraction failed');
    } finally {
      setExtractingId(null);
    }
  };

  const tabStyle = (tab: Tab) => ({
    color: activeTab === tab ? theme.primary : theme.muted,
    borderBottom: activeTab === tab ? `2px solid ${theme.primary}` : '2px solid transparent',
  });

  return (
    <>
      {/* Sub-tab toggle */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex gap-1">
          {(['venues', 'templates'] as Tab[]).map((tab) => (
            <button key={tab} onClick={() => { setActiveTab(tab); setSearch(''); }}
              className="px-4 py-1.5 text-sm font-medium capitalize transition-colors"
              style={tabStyle(tab)}>
              {tab}
            </button>
          ))}
        </div>

        <button
          onClick={() => activeTab === 'venues' ? setShowCreateVenue(true) : setShowCreateTemplate(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all hover:opacity-80 active:scale-95"
          style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}>
          <Plus size={13} />
          {activeTab === 'venues' ? 'Add venue' : 'Add template'}
        </button>
      </div>

      {/* Search */}
      <div className="relative mb-5">
        <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: theme.muted }} />
        <input value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder={activeTab === 'venues' ? 'Search venues…' : 'Search templates…'}
          className="w-full rounded-xl border pl-8 pr-3 py-2 text-sm focus:outline-none"
          style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text }} />
      </div>

      {error && <p className="text-sm text-red-500 mb-4">{error}</p>}
      {extractError && <p className="text-sm text-red-500 mb-4">{extractError}</p>}

      {loading ? (
        <div className="flex items-center justify-center py-16" style={{ color: theme.muted }}>
          <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin mr-3" />
          <span className="text-sm">Loading…</span>
        </div>
      ) : (
        <>
          {activeTab === 'venues' && (
            filteredVenues.length === 0
              ? <div className="py-12 text-center text-sm" style={{ color: theme.muted }}>{search ? 'No venues match your search.' : 'No venues yet. Add one above.'}</div>
              : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredVenues.map((v) => (
                    <VenueCard key={v.id} venue={v} onClick={() => setSelectedVenueId(v.id)} theme={theme} />
                  ))}
                </div>
              )
          )}

          {activeTab === 'templates' && (
            filteredTemplates.length === 0
              ? <div className="py-12 text-center text-sm" style={{ color: theme.muted }}>{search ? 'No templates match your search.' : 'No templates yet. Add one above.'}</div>
              : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredTemplates.map((t) => (
                    <TemplateCard key={t.id} template={t}
                      onExtract={extractingId === t.id ? () => {} : handleExtract}
                      extracting={extractingId === t.id}
                      theme={theme} />
                  ))}
                </div>
              )
          )}
        </>
      )}

      <CreateVenueModal
        open={showCreateVenue}
        theme={theme}
        labId={labId}
        onClose={() => setShowCreateVenue(false)}
        onCreated={(v) => { setVenues((prev) => [v, ...prev]); setShowCreateVenue(false); }}
      />
      <CreateTemplateModal
        open={showCreateTemplate}
        theme={theme}
        onClose={() => setShowCreateTemplate(false)}
        onCreated={(t) => { setTemplates((prev) => [t, ...prev]); setShowCreateTemplate(false); }}
      />
      <VenueDetailPanel venueId={selectedVenueId} onClose={() => setSelectedVenueId(null)} theme={theme} />
      <TemplateExtractPanel
        extract={extractPanel}
        onClose={() => setExtractPanel(null)}
        onVenueCreated={(v) => { setVenues((prev) => [v, ...prev]); setExtractPanel(null); setActiveTab('venues'); }}
        theme={theme}
      />
    </>
  );
}
