'use client';

import { useState, useEffect } from 'react';
import { useTheme } from 'next-themes';
import { LabHeader } from './LabHeader';
import { TabNavigation } from './TabNavigation';
import { PaperCard } from './PaperCard';
import LabActivity from "./score/LabActivity";
import { PaperDetailPanel, PaperData, PaperStatusType } from './paper/PaperDetailPanel';
import { Leaf } from 'lucide-react';
import { getAllPapers } from '@/lib/api';
import { NewPaperModal } from './NewPaperModal';
import { LabCalendar } from './calendar/LabCalendar';
import { VenuesSection } from '../venues/VenuesSection';

type MemberItem = { name: string; role: string; user_id?: string; email?: string };

export default function LabContent({
  labId,
  labName,
  labDefinition,
  members: membersProp,
  onUpdateDefinition,
  inviteCode,
  onBack,
  memberCount = 0,
}: {
  labId: string;
  labName?: string;
  labDefinition?: string;
  members?: (MemberItem & { is_me?: boolean })[];
  onUpdateDefinition?: (nextDefinition: string) => Promise<void>;
  inviteCode?: string;
  onBack?: () => void;
  memberCount?: number;
}) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const [activeTab, setActiveTab] = useState('papers');
  const [selectedPaper, setSelectedPaper] = useState<PaperData | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterRound, setFilterRound] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [calendarFocusVersion, setCalendarFocusVersion] = useState(0);

  const [papers, setPapers] = useState<(PaperData & { collaborators: string[]; lastEdited: string })[]>([]);
  const [papersLoading, setPapersLoading] = useState(false);
  const [papersError, setPapersError] = useState<string | null>(null);
  const [showNewPaper, setShowNewPaper] = useState(false);
  const [definitionDraft, setDefinitionDraft] = useState(labDefinition ?? '');
  const [savingDefinition, setSavingDefinition] = useState(false);

  const syncPapers = async (withLoading = false) => {
    if (withLoading) setPapersLoading(true);
    try {
      const data = await getAllPapers(labId);
      const mapped = data.map((p) => {
        const assignmentStatuses = new Map(
          (p.requests ?? [])
            .filter((r) => r.type === 'assignment')
            .map((r) => [r.reviewer_info.id, r.status] as const)
        );
        const approvedReviewers = p.reviewers.filter((r) => {
          const status = assignmentStatuses.get(r.id);
          return !status || status === 'approved';
        });
        return {
        id: p.id,
        title: p.title,
        status: p.status as PaperStatusType,
        overleafUrl: p.overleaf_url,
        overleafInviteUrl: p.overleaf_invite_url,
        abstract: p.abstract,
        reviewers: p.reviewers,
        declined_reviewers: p.declined_reviewers,
        requests: p.requests,
        author_submission_request: p.author_submission_request,
        author_ids: p.author_ids,
        authors: p.authors,
        deadline_date: p.deadline_date,
        response_deadline: p.response_deadline,
        role: 'host' as const,
        collaborators: approvedReviewers.map((r) => r.name),
        lastEdited: 'recently',
        round: p.round ?? 1,
        venue_id: p.venue_id ?? null,
        review_done_checklist: p.review_done_checklist,
        members: members.map(m => ({ name: m.name, user_id: m.user_id || m.name, email: m.email })),
      };
      });
      setPapers(mapped);
      setPapersError(null);
    } catch (err) {
      setPapersError(err instanceof Error ? err.message : 'Failed to load papers');
    } finally {
      if (withLoading) setPapersLoading(false);
    }
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    void syncPapers(true);
  }, [mounted, labId]);

  useEffect(() => {
    if (!mounted || activeTab !== 'papers') return;

    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      void syncPapers(false);
    };

    const id = setInterval(() => {
      tick();
    }, 20000);

    tick();

    return () => clearInterval(id);
  }, [mounted, activeTab, labId]);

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
    innerBg: darkMode ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
    deepLeaf: '#1c451c',
    chipBgHost: darkMode ? 'rgba(74,222,128,0.12)' : 'rgba(5,150,105,0.08)',
    chipBgAttendee: darkMode ? 'rgba(15,118,110,0.18)' : 'rgba(15,118,110,0.08)',
    hoverHost: darkMode ? 'rgba(74,222,128,0.08)' : 'rgba(47,125,50,0.05)',
    hoverAttendee: darkMode ? 'rgba(15,118,110,0.12)' : 'rgba(15,118,110,0.05)',
    danger: '#ef4444',
  };

  const fallbackMembers: (MemberItem & { is_me: boolean })[] = [
    { name: 'Lara Moon', role: 'Lab Lead', is_me: false },
    { name: 'Emma Wilson', role: 'Researcher', is_me: false },
    { name: 'James Taylor', role: 'ML Engineer', is_me: false },
    { name: 'Michael Park', role: 'PhD Student', is_me: false },
  ];

  const members = membersProp && membersProp.length > 0 ? membersProp : fallbackMembers;

  if (!mounted) return null;

  const allRounds = Array.from(new Set(papers.map((p) => (p as any).round ?? 1))).sort((a, b) => a - b);

  const filteredPapers = papers.filter((p) => {
    const matchesFilter = filterStatus === 'all' || p.status === filterStatus;
    const matchesRound = filterRound === null || ((p as any).round ?? 1) === filterRound;
    const matchesSearch = p.title.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesFilter && matchesRound && matchesSearch;
  });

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
            memberCount={members.length}
            paperCount={papers.length}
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
                if (tab === 'calendar') setCalendarFocusVersion(v => v + 1);
                setActiveTab(tab);
              }}
              theme={theme}
              tabs={['papers', 'members', 'calendar', 'activity', 'settings']}
            />

            <div className="p-8">
              {activeTab === 'papers' && (
                <>
                  {/* Search + Filters */}
                  <div className="flex flex-col gap-3 mb-8">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                      {/* Stage Filters — 4 active review stages only */}
                      <div
                        className="flex bg-neutral-100 dark:bg-neutral-900/50 p-1 rounded-2xl border overflow-x-auto whitespace-nowrap hide-scrollbar"
                        style={{ borderColor: theme.border }}
                      >
                        {[
                          { id: 'all', label: 'All Papers' },
                          { id: 'reviewer_assignment', label: 'Assigning' },
                          { id: 'venue_decision', label: 'Venue Decision' },
                          { id: 'in_review', label: 'In Review' },
                          { id: 'review_done', label: 'Review Done' },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            onClick={() => setFilterStatus(tab.id)}
                            className="px-4 py-1.5 rounded-xl text-sm font-medium transition flex-shrink-0"
                            style={{
                              background: filterStatus === tab.id ? theme.surface : 'transparent',
                              color: filterStatus === tab.id ? theme.text : theme.muted,
                              boxShadow: filterStatus === tab.id ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                            }}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      {/* Search */}
                      <div className="relative w-full md:w-80">
                        <input
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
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

                    {/* Round Filter */}
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium" style={{ color: theme.muted }}>Round:</span>
                      <div className="flex gap-1.5 flex-wrap">
                        <button
                          onClick={() => setFilterRound(null)}
                          className="px-3 py-1 rounded-lg text-xs font-medium transition"
                          style={{
                            background: filterRound === null ? theme.primary : 'transparent',
                            color: filterRound === null ? '#fff' : theme.muted,
                            border: `1px solid ${filterRound === null ? theme.primary : theme.border}`,
                          }}
                        >
                          All ({papers.length})
                        </button>
                        {allRounds.map((r) => {
                          const count = papers.filter(p => ((p as any).round ?? 1) === r).length;
                          const active = filterRound === r;
                          return (
                            <button
                              key={r}
                              onClick={() => setFilterRound(active ? null : r)}
                              className="px-3 py-1 rounded-lg text-xs font-medium transition"
                              style={{
                                background: active ? theme.primary : 'transparent',
                                color: active ? '#fff' : theme.muted,
                                border: `1px solid ${active ? theme.primary : theme.border}`,
                              }}
                            >
                              R{r} — {count}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {papersLoading && (
                    <div className="text-center py-10" style={{ color: theme.muted }}>
                      <div className="inline-block w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin mb-2" />
                      <p className="text-sm">Loading papers...</p>
                    </div>
                  )}

                  {papersError && !papersLoading && (
                    <div className="text-center py-10 text-red-400 text-sm">
                      <p>⚠ {papersError}</p>
                      <p className="text-xs mt-1 opacity-70">Make sure the backend is running on port 8000.</p>
                    </div>
                  )}

                  {!papersLoading && !papersError && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 auto-rows-fr">
                      {filterStatus === 'all' && (
                        <button
                          onClick={() => setShowNewPaper(true)}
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
                      )}

                      {filteredPapers.map((paper, index) => (
                        <PaperCard
                          key={index}
                          title={paper.title}
                          status={paper.status}
                          round={(paper as any).round ?? 1}
                          collaborators={paper.collaborators}
                          collaboratorsLabel="Reviewers"
                          lastEdited={paper.lastEdited}
                          theme={theme}
                          darkMode={darkMode}
                          pendingRequests={
                            (paper.requests?.filter((r) => r.status === 'pending').length || 0) +
                            (paper.author_submission_request?.status === 'pending' ? 1 : 0)
                          }
                          onClick={() => setSelectedPaper(paper)}
                        />
                      ))}
                    </div>
                  )}

                  {!papersLoading && !papersError && filteredPapers.length === 0 && (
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

              {activeTab === 'activity' && (
                <LabActivity labId={labId} />
              )}

              {activeTab === 'calendar' && (
                <LabCalendar focusVersion={calendarFocusVersion} role="host" labId={labId} theme={theme} darkMode={darkMode} />
              )}

              {activeTab === 'settings' && (
                <div className="space-y-8 max-w-xl">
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

      <PaperDetailPanel
        paper={selectedPaper}
        onClose={() => setSelectedPaper(null)}
        labId={labId}
        onPaperUpdated={(updated) => {
          setPapers((prev) =>
            prev.map((p) =>
              p.id === updated.id
                ? {
                    ...p,
                    status: updated.status as PaperStatusType,
                    reviewers: updated.reviewers,
                    declined_reviewers: updated.declined_reviewers,
                    requests: updated.requests,
                    author_submission_request: updated.author_submission_request,
                    author_ids: updated.author_ids,
                    authors: updated.authors,
                    venue_id: updated.venue_id ?? null,
                    collaborators: updated.reviewers.map(r => r.name),
                    deadline_date: updated.deadline_date,
                    response_deadline: updated.response_deadline,
                    round: updated.round,
                    review_done_checklist: updated.review_done_checklist,
                  }
                : p
            )
          );
          setSelectedPaper((prev) =>
            prev?.id === updated.id
              ? {
                  ...prev,
                  status: updated.status as PaperStatusType,
                  reviewers: updated.reviewers,
                  declined_reviewers: updated.declined_reviewers,
                  requests: updated.requests,
                  author_submission_request: updated.author_submission_request,
                  author_ids: updated.author_ids,
                  authors: updated.authors,
                  venue_id: updated.venue_id ?? null,
                  deadline_date: updated.deadline_date,
                  response_deadline: updated.response_deadline,
                  round: updated.round,
                  review_done_checklist: updated.review_done_checklist,
                }
              : prev
          );
        }}
      />

      <NewPaperModal
        open={showNewPaper}
        onClose={() => setShowNewPaper(false)}
        labId={labId}
        onCreated={(paper) => {
          setPapers((prev) => [
            ...prev,
            {
              id: paper.id,
              title: paper.title,
              status: paper.status as PaperStatusType,
              overleafUrl: paper.overleaf_url,
              overleafInviteUrl: paper.overleaf_invite_url,
              abstract: paper.abstract,
              reviewers: paper.reviewers,
              declined_reviewers: paper.declined_reviewers,
              requests: paper.requests,
              author_submission_request: paper.author_submission_request,
              author_ids: paper.author_ids,
              authors: paper.authors,
              deadline_date: paper.deadline_date,
              response_deadline: paper.response_deadline,
              role: 'host' as const,
              collaborators: paper.authors,
              lastEdited: 'just now',
              members: members.map(m => ({ name: m.name, user_id: m.user_id || m.name })),
            },
          ]);
        }}
      />
    </div>
  );
}
