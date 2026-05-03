'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { LabHeader } from './LabHeader';
import { TabNavigation } from './TabNavigation';
import LabActivity from './score/LabActivity';
import { PapersTab } from '@/components/papers/PapersTab';
import { listPapers, type Paper } from '@/lib/papers';
import { LabCalendar } from './calendar/LabCalendar';
import { VenuesSection } from '@/components/venues/VenuesSection';

type MemberItem = { name: string; role: string; user_id?: string; email?: string };

export default function LabContent({
  labId,
  labName,
  labDefinition,
  members: membersProp,
  onUpdateDefinition,
  inviteCode,
  memberCount = 0,
  onRefreshLab,
  initialPapers,
}: {
  labId: string;
  labName?: string;
  labDefinition?: string;
  members?: (MemberItem & { is_me?: boolean })[];
  onUpdateDefinition?: (nextDefinition: string) => Promise<void>;
  inviteCode?: string;
  onBack?: () => void;
  memberCount?: number;
  onRefreshLab?: () => void | Promise<void>;
  initialPapers?: Paper[] | null;
}) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState('papers');
  const [calendarFocusVersion, setCalendarFocusVersion] = useState(0);
  const [definitionDraft, setDefinitionDraft] = useState(labDefinition ?? '');
  const [savingDefinition, setSavingDefinition] = useState(false);
  const [refreshKeys, setRefreshKeys] = useState<Record<string, number>>({});
  const [paperCount, setPaperCount] = useState(initialPapers?.length ?? 0);

  const refreshTab = (tab: string) => {
    setRefreshKeys((prev) => ({ ...prev, [tab]: (prev[tab] ?? 0) + 1 }));
    if ((tab === 'members' || tab === 'settings') && onRefreshLab) {
      void onRefreshLab();
    }
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setDefinitionDraft(labDefinition ?? '');
  }, [labDefinition]);

  useEffect(() => {
    let cancelled = false;

    const syncPaperCount = async () => {
      try {
        const papers = await listPapers(labId);
        if (!cancelled) {
          setPaperCount(papers.length);
        }
      } catch {
        /* keep the current count */
      }
    };

    void syncPaperCount();

    const onChanged = () => {
      void syncPaperCount();
    };

    window.addEventListener('papers:changed', onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener('papers:changed', onChanged);
    };
  }, [labId]);

  const darkMode = mounted ? resolvedTheme === 'dark' : false;

  const theme = {
    bg: darkMode ? '#0e1216' : '#f0f2f4',
    surface: darkMode ? '#13181e' : '#ffffff',
    surfaceMuted: darkMode ? 'rgba(17,23,20,0.92)' : 'rgba(255,255,255,0.92)',
    text: darkMode ? '#f3f4f6' : '#111827',
    muted: darkMode ? '#9ca3af' : '#6b7280',
    border: darkMode ? 'rgba(42,47,44,0.9)' : 'rgba(229,231,235,0.9)',
    primary: darkMode ? '#4ade80' : '#2f7d32',
    secondary: '#059669',
    tertiary: '#0f766e',
    innerBg: darkMode ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
    deepLeaf: '#1c451c',
    chipBgHost: darkMode ? 'rgba(74,222,128,0.12)' : 'rgba(5,150,105,0.08)',
    chipBgAttendee: darkMode ? 'rgba(15,118,110,0.18)' : 'rgba(15,118,110,0.08)',
    hoverHost: darkMode ? 'rgba(74,222,128,0.08)' : 'rgba(47,125,50,0.05)',
    hoverAttendee: darkMode ? 'rgba(15,118,110,0.12)' : 'rgba(15,118,110,0.05)',
    danger: '#ef4444',
  };

  const fallbackMembers: (MemberItem & { is_me: boolean })[] = [];
  const members = membersProp && membersProp.length > 0 ? membersProp : fallbackMembers;

  if (!mounted) return null;

  void memberCount;

  return (
    <div
      className="flex-1 w-full min-h-full transition-colors duration-300 relative"
      style={{ color: theme.text }}
    >
      <div className="max-w-[90rem] mx-auto px-6 py-10 w-full h-full">
        <div className="mb-8">
          <LabHeader
            labId={labId}
            labName={labName}
            labDefinition={labDefinition}
            theme={theme}
            darkMode={darkMode}
            showNewPaper={false}
            inviteCode={inviteCode}
            onBack={undefined}
            paperCount={paperCount}
            memberCount={members.length}
          />
        </div>

        <div className="glass-card rounded-3xl overflow-hidden relative">
          <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-primary/30 to-transparent opacity-80 shadow-sm" />
          <div className="absolute -top-40 -right-40 w-80 h-80 bg-gradient-radial from-primary/10 via-primary/5 to-transparent rounded-full blur-[120px] pointer-events-none z-0" />
          <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-gradient-radial from-secondary/10 via-secondary/5 to-transparent rounded-full blur-[100px] pointer-events-none z-0" />

          <div className="relative z-10 w-full">
            <TabNavigation
              activeTab={activeTab}
              setActiveTab={(tab) => {
                if (tab === 'calendar') setCalendarFocusVersion((v) => v + 1);
                setActiveTab(tab);
              }}
              theme={theme}
              tabs={['papers', 'members', 'calendar', 'activity', 'settings']}
              onRefresh={refreshTab}
            />

            <div className="p-8">
              {activeTab === 'papers' && (
                <PapersTab
                  key={`papers-${refreshKeys.papers ?? 0}`}
                  labId={labId}
                  canCreate={true}
                  role="host"
                  initialPapers={initialPapers}
                />
              )}

              {activeTab === 'members' && (
                <div
                  key={`members-${refreshKeys.members ?? 0}`}
                  className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6"
                >
                  {members.map((member, index) => (
                    <div
                      key={index}
                      className="border rounded-2xl p-6 flex items-center gap-4 shadow-sm transition hover:-translate-y-[2px]"
                      style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                    >
                      <div
                        className="w-12 h-12 rounded-full flex items-center justify-center text-sm font-semibold"
                        style={{
                          backgroundColor: theme.bg,
                          color: theme.text,
                          border: `1px solid ${theme.border}`,
                        }}
                      >
                        {member.name
                          .split(' ')
                          .map((n) => n[0])
                          .join('')}
                      </div>
                      <div>
                        <p className="font-medium" style={{ color: theme.text }}>
                          {member.name} {member.is_me && <span className="text-xs opacity-60 ml-1">(Me)</span>}
                        </p>
                        <p className="text-sm" style={{ color: theme.muted }}>
                          {member.role}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeTab === 'calendar' && (
                <LabCalendar
                  focusVersion={calendarFocusVersion}
                  role="host"
                  labId={labId}
                  theme={theme}
                  darkMode={darkMode}
                />
              )}

              {activeTab === 'activity' && (
                <LabActivity key={`activity-${refreshKeys.activity ?? 0}`} labId={labId} />
              )}

              {activeTab === 'settings' && (
                <div key={`settings-${refreshKeys.settings ?? 0}`} className="space-y-8 max-w-xl">
                  <div className="space-y-4">
                    <h3 className="text-base font-semibold" style={{ color: theme.text }}>
                      Lab Definition
                    </h3>
                    <textarea
                      value={definitionDraft}
                      onChange={(e) => setDefinitionDraft(e.target.value)}
                      rows={4}
                      className="w-full rounded-xl border px-3 py-2 text-sm"
                      style={{
                        borderColor: theme.border,
                        backgroundColor: theme.surfaceMuted,
                        color: theme.text,
                      }}
                      placeholder="Write a short definition of what this lab does..."
                      disabled={!onUpdateDefinition}
                    />
                    <div>
                      <button
                        type="button"
                        className="rounded-lg border px-3 py-1.5 text-xs"
                        style={{
                          borderColor: theme.border,
                          backgroundColor: theme.chipBgHost,
                          color: theme.primary,
                        }}
                        disabled={!onUpdateDefinition || savingDefinition}
                        onClick={async () => {
                          if (!onUpdateDefinition) return;
                          setSavingDefinition(true);
                          try {
                            await onUpdateDefinition(definitionDraft);
                          } finally {
                            setSavingDefinition(false);
                          }
                        }}
                      >
                        {savingDefinition ? 'Saving...' : 'Save Definition'}
                      </button>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-base font-semibold mb-4" style={{ color: theme.text }}>
                      Venues
                    </h3>
                    <VenuesSection theme={theme} labId={labId || undefined} />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
