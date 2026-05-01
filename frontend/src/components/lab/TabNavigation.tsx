'use client';

export function TabNavigation({
  activeTab,
  setActiveTab,
  theme,
  tabs = ['papers', 'members', 'activity', 'settings'],
}: {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  theme: any;
  tabs?: string[];
}) {
  return (
    <div className="flex gap-8 px-8 pt-6 border-b" style={{ borderColor: theme.border }}>
      {tabs.map((tab) => (
        <button
          key={tab}
          onClick={() => setActiveTab(tab)}
          className="pb-4 capitalize transition font-medium"
          style={{
            // Neutral text normally, primary only if active
            color: activeTab === tab ? theme.text : theme.muted,
            borderBottomWidth: activeTab === tab ? '2px' : '0px',
            borderBottomColor: theme.primary, // 10% Accent color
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
  );
}
