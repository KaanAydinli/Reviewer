'use client';

import { useState, useEffect } from 'react';
import { useTheme } from 'next-themes';
import { LabHeader } from './LabHeader';
import { TabNavigation } from './TabNavigation';
import { PaperCard } from './PaperCard';
import LabActivity from "./score/LabActivity";
import { PaperDetailPanel, PaperData } from './paper/PaperDetailPanel';
import { Leaf } from 'lucide-react';

type MemberItem = { name: string; role: string };

export default function LabContent({
  labId,
  labName,
  labDefinition,
  members: membersProp,
  onUpdateDefinition,
}: {
  labId: string;
  labName?: string;
  labDefinition?: string;
  members?: MemberItem[];
  onUpdateDefinition?: (nextDefinition: string) => Promise<void>;
}) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const [activeTab, setActiveTab] = useState('papers');
  const [selectedPaper, setSelectedPaper] = useState<PaperData | null>(null);

  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [definitionDraft, setDefinitionDraft] = useState(labDefinition ?? '');
  const [savingDefinition, setSavingDefinition] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setDefinitionDraft(labDefinition ?? '');
  }, [labDefinition]);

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
    deepLeaf: '#1c451c',
    chipBgHost: darkMode ? 'rgba(74,222,128,0.12)' : 'rgba(5,150,105,0.08)',
    chipBgAttendee: darkMode ? 'rgba(15,118,110,0.18)' : 'rgba(15,118,110,0.08)',
    hoverHost: darkMode ? 'rgba(74,222,128,0.08)' : 'rgba(47,125,50,0.05)',
    hoverAttendee: darkMode ? 'rgba(15,118,110,0.12)' : 'rgba(15,118,110,0.05)',
    danger: '#ef4444',
  };

  const papers: (PaperData & { collaborators: string[]; lastEdited: string })[] = [
    {
      title: 'Transformer Architectures for Natural Language Understanding',
      status: 'published',
      collaborators: ['Alex Chen', 'Sarah Lee', 'Michael Park'],
      lastEdited: '2 days ago',
      role: 'host',
      overleafUrl: 'https://www.overleaf.com',
      reviewers: [
        { name: 'Emma Wilson', avatar: 'EW' },
        { name: 'James Taylor', avatar: 'JT' },
      ],
    },
    {
      title: 'Ethical Considerations in AI Decision Making Systems',
      status: 'reviewing',
      collaborators: ['Emma Wilson', 'James Taylor'],
      lastEdited: '1 week ago',
      role: 'reviewer',
      overleafUrl: 'https://www.overleaf.com',
      reviewers: [
        { name: 'You', avatar: 'YO' },
        { name: 'Sarah Lee', avatar: 'SL' },
      ],
    },
    {
      title: 'Federated Learning for Privacy-Preserving Medical Diagnosis',
      status: 'draft',
      collaborators: ['Lara Moon', 'Michael Park', 'Alex Chen'],
      lastEdited: '3 days ago',
      role: 'author',
      overleafUrl: 'https://www.overleaf.com',
      reviewers: [
        { name: 'Emma Wilson', avatar: 'EW', reviewComplete: true },
        { name: 'James Taylor', avatar: 'JT', reviewComplete: false },
      ],
    },
  ];

  const fallbackMembers = [
    { name: 'Lara Moon', role: 'Lab Lead' },
    { name: 'Emma Wilson', role: 'Researcher' },
    { name: 'James Taylor', role: 'ML Engineer' },
    { name: 'Michael Park', role: 'PhD Student' },
  ];

  const members = membersProp && membersProp.length > 0 ? membersProp : fallbackMembers;

  if (!mounted) return null;

  const filteredPapers = papers.filter((p) => {
    if (filterStatus === 'all') return true;
    return p.status === filterStatus;
  });

  return (
    <div
      className="flex-1 w-full min-h-full transition-colors duration-300 relative"
      style={{ color: theme.text, backgroundColor: theme.bg }}
    >
      {/* Dynamic Background Elements */}
      <div className="fixed top-0 left-0 w-full h-[100vh] overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/20 rounded-full blur-[120px] mix-blend-screen opacity-50 dark:opacity-30"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-accent/20 rounded-full blur-[150px] mix-blend-screen opacity-50 dark:opacity-30"></div>

        {/* Subtle Background Leaf Icon */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-[0.03] dark:opacity-[0.01]">
          <Leaf className="w-[800px] h-[800px] text-foreground" strokeWidth={0.5} />
        </div>
      </div>

      <div className="relative z-10 max-w-[90rem] mx-auto px-6 py-10 w-full h-full">
        <div className="mb-8">
          <LabHeader
            labId={labId}
            labName={labName}
            labDefinition={labDefinition}
            theme={theme}
            darkMode={darkMode}
            showNewPaper={false}
          />
        </div>

        <div className="glass-card rounded-3xl overflow-hidden relative">
          <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-primary/30 to-transparent opacity-80 shadow-sm" />
          <div className="absolute -top-40 -right-40 w-80 h-80 bg-gradient-radial from-primary/10 via-primary/5 to-transparent rounded-full blur-[120px] pointer-events-none z-0" />
          <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-gradient-radial from-secondary/10 via-secondary/5 to-transparent rounded-full blur-[100px] pointer-events-none z-0" />

          <div className="relative z-10 w-full">
            <TabNavigation activeTab={activeTab} setActiveTab={setActiveTab} theme={theme} />

            <div className="p-8">
              {activeTab === 'papers' && (
                <>
                  {/* Search + Filters */}
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
                    {/* Filters */}
                    <div
                      className="flex bg-neutral-100 dark:bg-neutral-900/50 p-1 rounded-2xl border"
                      style={{ borderColor: theme.border }}
                    >
                      <button
                        onClick={() => setFilterStatus('all')}
                        className="px-4 py-1.5 rounded-xl text-sm font-medium transition"
                        style={{
                          background: filterStatus === 'all' ? theme.surface : 'transparent',
                          color: filterStatus === 'all' ? theme.text : theme.muted,
                          boxShadow: filterStatus === 'all' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                        }}
                      >
                        All Papers
                      </button>
                      <button
                        onClick={() => setFilterStatus('reviewing')}
                        className="px-4 py-1.5 rounded-xl text-sm font-medium transition"
                        style={{
                          background: filterStatus === 'reviewing' ? theme.surface : 'transparent',
                          color: filterStatus === 'reviewing' ? theme.text : theme.muted,
                          boxShadow:
                            filterStatus === 'reviewing' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                        }}
                      >
                        In Progress
                      </button>
                      <button
                        onClick={() => setFilterStatus('published')}
                        className="px-4 py-1.5 rounded-xl text-sm font-medium transition"
                        style={{
                          background: filterStatus === 'published' ? theme.surface : 'transparent',
                          color: filterStatus === 'published' ? theme.text : theme.muted,
                          boxShadow:
                            filterStatus === 'published' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                        }}
                      >
                        Finished
                      </button>
                      <button
                        onClick={() => setFilterStatus('draft')}
                        className="px-4 py-1.5 rounded-xl text-sm font-medium transition"
                        style={{
                          background: filterStatus === 'draft' ? theme.surface : 'transparent',
                          color: filterStatus === 'draft' ? theme.text : theme.muted,
                          boxShadow:
                            filterStatus === 'draft' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                        }}
                      >
                        Drafts
                      </button>
                    </div>

                    {/* Search */}
                    <div className="relative w-full md:w-80">
                      <input
                        placeholder="Search papers..."
                        className="border text-sm rounded-2xl pl-10 pr-4 py-2 w-full focus:outline-none focus:ring-1 transition"
                        style={{
                          backgroundColor: theme.bg,
                          borderColor: theme.border,
                          color: theme.text,
                          outlineColor: theme.primary,
                        }}
                      />
                      <svg
                        className="absolute left-3 top-2.5 w-4 h-4"
                        style={{ color: theme.muted }}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                        />
                      </svg>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 auto-rows-fr">
                    <button
                      className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed p-6 text-center shadow-sm transition duration-200 hover:-translate-y-[2px] group"
                      style={{
                        borderColor: theme.border,
                        backgroundColor: 'transparent',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = theme.surface;
                        e.currentTarget.style.borderColor = theme.primary;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent';
                        e.currentTarget.style.borderColor = theme.border;
                      }}
                    >
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-full text-xl font-light mb-3 transition-colors"
                        style={{
                          backgroundColor: theme.surface,
                          color: theme.text,
                          border: `1px solid ${theme.border}`,
                        }}
                      >
                        +
                      </div>
                      <h3 className="text-base font-medium" style={{ color: theme.text }}>
                        Create New Paper
                      </h3>
                      <p className="mt-1 text-xs leading-5" style={{ color: theme.muted }}>
                        Start a new draft or import from Overleaf.
                      </p>
                    </button>

                    {filteredPapers.map((paper, index) => (
                      <PaperCard
                        key={index}
                        title={paper.title}
                        status={paper.status}
                        collaborators={paper.collaborators}
                        lastEdited={paper.lastEdited}
                        theme={theme}
                        darkMode={darkMode}
                        onClick={() => setSelectedPaper(paper)}
                      />
                    ))}
                  </div>

                  {filteredPapers.length === 0 && (
                    <div className="text-center py-16" style={{ color: theme.muted }}>
                      <p>No papers match the selected filter.</p>
                    </div>
                  )}
                </>
              )}

              {activeTab === 'members' && (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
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
                          {member.name}
                        </p>
                        <p className="text-sm" style={{ color: theme.muted }}>
                          {member.role}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeTab === 'activity' && (
                <LabActivity labId={labId} />
              )}

              {activeTab === 'settings' && (
                <div className="space-y-4 max-w-xl">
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
              )}
            </div>
           
          </div>
        </div>
      </div>

      <PaperDetailPanel paper={selectedPaper} onClose={() => setSelectedPaper(null)} />
    </div>
  );
}
