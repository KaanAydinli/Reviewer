'use client';

import { useState } from 'react';
import { RefreshCw } from 'lucide-react';

export function TabNavigation({
  activeTab,
  setActiveTab,
  theme,
  tabs = ['papers', 'members', 'activity', 'settings'],
  onRefresh,
}: {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  theme: any;
  tabs?: string[];
  onRefresh?: (tab: string) => void;
}) {
  const [spinningTab, setSpinningTab] = useState<string | null>(null);

  const handleRefresh = () => {
    if (!onRefresh) return;
    onRefresh(activeTab);
    setSpinningTab(activeTab);
    setTimeout(() => setSpinningTab(null), 600);
  };

  return (
    <div
      className="flex items-end justify-between gap-4 px-8 pt-6 border-b"
      style={{ borderColor: theme.border }}
    >
      <div className="flex gap-8">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className="pb-4 capitalize transition font-medium"
            style={{
              color: activeTab === tab ? theme.text : theme.muted,
              borderBottomWidth: activeTab === tab ? '2px' : '0px',
              borderBottomColor: theme.primary,
            }}
            onMouseEnter={(e) => {
              if (activeTab !== tab) {
                e.currentTarget.style.color = theme.text;
              }
            }}
            onMouseLeave={(e) => {
              if (activeTab !== tab) {
                e.currentTarget.style.color = theme.muted;
              }
            }}
          >
            {tab}
          </button>
        ))}
      </div>
      {onRefresh && (
        <button
          type="button"
          onClick={handleRefresh}
          aria-label={`Refresh ${activeTab}`}
          title={`Refresh ${activeTab}`}
          className="mb-3 flex h-7 w-7 items-center justify-center rounded-md border transition hover:bg-neutral-100 dark:hover:bg-neutral-800"
          style={{ borderColor: theme.border, color: theme.muted }}
        >
          <RefreshCw
            size={13}
            className={spinningTab === activeTab ? 'animate-spin' : ''}
          />
        </button>
      )}
    </div>
  );
}
