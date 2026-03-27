'use client';

import { useState, useEffect } from 'react';
import { useTheme } from 'next-themes';
import { LabHeader } from './LabHeader';
import { TabNavigation } from './TabNavigation';
import { PaperCard } from './PaperCard';
import { PaperDetailPanel, PaperData } from './paper/PaperDetailPanel';
import { Leaf } from 'lucide-react';

type MemberItem = { name: string; role: string };

export default function MemberLabContent({
  labId,
  labName,
  labDefinition,
  members: membersProp,
  onLeaveLab,
}: {
  labId: string;
  labName?: string;
  labDefinition?: string;
  members?: MemberItem[];
  onLeaveLab?: () => void;
}) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const [activeTab, setActiveTab] = useState('papers');
  const [paperView, setPaperView] = useState<'reviewer' | 'author'>('reviewer');
  const [selectedPaper, setSelectedPaper] = useState<PaperData | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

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

  const reviewerPapers: (PaperData & { collaborators: string[]; lastEdited: string })[] = [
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
      title: 'Causal Inference Methods in Observational Studies',
      status: 'reviewing',
      collaborators: ['Lara Moon', 'Alex Chen'],
      lastEdited: '3 days ago',
      role: 'reviewer',
      overleafUrl: 'https://www.overleaf.com',
      reviewers: [
        { name: 'You', avatar: 'YO' },
        { name: 'Michael Park', avatar: 'MP' },
      ],
    },
  ];

  const authorPapers: (PaperData & { collaborators: string[]; lastEdited: string })[] = [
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
    {
      title: 'Transformer Architectures for Natural Language Understanding',
      status: 'published',
      collaborators: ['Alex Chen', 'Sarah Lee', 'Michael Park'],
      lastEdited: '2 days ago',
      role: 'author',
      overleafUrl: 'https://www.overleaf.com',
      reviewers: [
        { name: 'Emma Wilson', avatar: 'EW', reviewComplete: true },
        { name: 'James Taylor', avatar: 'JT', reviewComplete: true },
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

  const activePapers = paperView === 'reviewer' ? reviewerPapers : authorPapers;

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
            showNewPaper={false}
            theme={theme}
            darkMode={darkMode}
          />
        </div>

        <div className="glass-card rounded-3xl overflow-hidden relative">
          <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-primary/30 to-transparent opacity-80 shadow-sm" />
          <div className="absolute -top-40 -right-40 w-80 h-80 bg-gradient-radial from-primary/10 via-primary/5 to-transparent rounded-full blur-[120px] pointer-events-none z-0" />
          <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-gradient-radial from-secondary/10 via-secondary/5 to-transparent rounded-full blur-[100px] pointer-events-none z-0" />

          <div className="relative z-10 w-full">
            <TabNavigation
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              theme={theme}
              tabs={['papers', 'members']}
            />

            <div className="p-8">
              {activeTab === 'papers' && (
                <>
                  {/* Toggle: Reviewer / Author and Search Bar */}
                  <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-8">
                    {/* 30% Surface Toggle Component */}
                    <div
                      className="flex items-center gap-1 p-1 rounded-2xl border"
                      style={{
                        backgroundColor: darkMode ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.02)',
                        borderColor: theme.border,
                      }}
                    >
                      <button
                        onClick={() => setPaperView('reviewer')}
                        className="px-5 py-2 rounded-xl text-sm font-medium transition-all duration-200"
                        style={{
                          backgroundColor: paperView === 'reviewer' ? theme.surface : 'transparent',
                          color: paperView === 'reviewer' ? theme.text : theme.muted,
                          boxShadow:
                            paperView === 'reviewer' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                        }}
                      >
                        Reviewing
                      </button>
                      <button
                        onClick={() => setPaperView('author')}
                        className="px-5 py-2 rounded-xl text-sm font-medium transition-all duration-200"
                        style={{
                          backgroundColor: paperView === 'author' ? theme.surface : 'transparent',
                          color: paperView === 'author' ? theme.text : theme.muted,
                          boxShadow: paperView === 'author' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                        }}
                      >
                        Authored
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

                  {/* Section label */}
                  <p
                    className="text-xs uppercase tracking-widest font-semibold mb-5"
                    style={{ color: theme.muted }}
                  >
                    {paperView === 'reviewer'
                      ? `Papers you're reviewing (${activePapers.length})`
                      : `Papers you authored (${activePapers.length})`}
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 auto-rows-fr">
                    {activePapers.map((paper, index) => (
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
                </>
              )}

              {activeTab === 'members' && (
                <div className="space-y-6">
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

                  {/* Leave lab button — only shown if onLeaveLab is provided */}
                  {onLeaveLab && (
                    <div className="pt-2 flex justify-end">
                      <button
                        onClick={onLeaveLab}
                        className="rounded-xl border px-4 py-2 text-sm font-medium transition hover:opacity-80"
                        style={{
                          borderColor: theme.danger,
                          color: theme.danger,
                          backgroundColor: 'transparent',
                        }}
                      >
                        Leave Lab
                      </button>
                    </div>
                  )}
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
