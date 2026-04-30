'use client';

import { useState, useEffect } from 'react';
import { useTheme } from 'next-themes';
import { LabHeader } from './LabHeader';
import { TabNavigation } from './TabNavigation';
import { PaperCard } from './PaperCard';
import { PaperDetailPanel, PaperData, PaperStatusType } from './paper/PaperDetailPanel';
import { Leaf, Bell, X } from 'lucide-react';
import { getAllPapers, getReviewerNotifications, dismissNotification, getCurrentUser } from '@/lib/api';
import type { UserNotification } from '@/lib/api';
import { NewPaperModal } from './NewPaperModal';
import { LabCalendar } from './calendar/LabCalendar';
import LabActivity from './score/LabActivity';
import { VenuesSection } from '../venues/VenuesSection';

type MemberItem = { name: string; role: string; is_me?: boolean; user_id?: string };

const getPaperRound = (paper: { round?: unknown }): number => {
  const rawRound = paper.round;
  if (typeof rawRound === 'number' && Number.isFinite(rawRound) && rawRound >= 1) {
    return Math.floor(rawRound);
  }
  if (typeof rawRound === 'string') {
    const parsed = Number(rawRound);
    if (Number.isFinite(parsed) && parsed >= 1) {
      return Math.floor(parsed);
    }
  }
  return 1;
};

export default function MemberLabContent({
  labId,
  labName,
  labDefinition,
  members: membersProp,
  onLeaveLab,
  onBack,
  memberCount = 0,
}: {
  labId: string;
  labName?: string;
  labDefinition?: string;
  members?: MemberItem[];
  onLeaveLab?: () => void | Promise<void>;
  onBack?: () => void;
  memberCount?: number;
}) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const [activeTab, setActiveTab] = useState('papers');
  const [paperView, setPaperView] = useState<'reviewer' | 'author'>('reviewer');
  const [selectedPaper, setSelectedPaper] = useState<PaperData | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterRound, setFilterRound] = useState<number | null>(null);
  const [calendarFocusVersion, setCalendarFocusVersion] = useState(0);

  const [allPapers, setAllPapers] = useState<(PaperData & { authors: string[]; collaborators: string[]; lastEdited: string })[]>([]);
  const [papersLoading, setPapersLoading] = useState(false);
  const [papersError, setPapersError] = useState<string | null>(null);
  const [showNewPaper, setShowNewPaper] = useState(false);

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserName, setCurrentUserName] = useState('Emma Wilson');

  const [notifications, setNotifications] = useState<UserNotification[]>([]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    getCurrentUser()
      .then((user) => {
        if (!user) return;
        if (typeof user.id === 'string' && user.id) {
          setCurrentUserId(user.id);
        }
        if (typeof user.email === 'string' && user.email) {
          setCurrentUserName(user.email);
        }
      })
      .catch(() => {
        // Keep fallback identity for local/demo mode.
      });
  }, [mounted]);

  // Fetch all papers from backend (includes drafts — author view)
  useEffect(() => {
    if (!mounted) return;
    setPapersLoading(true);
    getAllPapers(labId)
      .then((data) => {
        const mapped = data.map((p) => ({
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
          // collaborators shown on card = the paper's actual authors
          collaborators: p.authors,
          role: 'reviewer' as const,
          lastEdited: 'recently',
          members: members.map(m => ({ name: m.name, user_id: m.user_id || m.name })),
          currentUserId: currentUserId ?? undefined,
          round: getPaperRound({ round: p.round }),
          venue_id: p.venue_id ?? null,
        }));
        setAllPapers(mapped);
      })
      .catch((err) => setPapersError(err.message ?? 'Failed to load papers'))
      .finally(() => setPapersLoading(false));
      
    // Fetch notifications
    if (currentUserId) {
      getReviewerNotifications(currentUserId)
        .then(setNotifications)
        .catch(() => setNotifications([]));
    } else {
      setNotifications([]);
    }
  }, [mounted, labId, currentUserId]);

  const handleDismissNotification = async (notifId: string) => {
    if (!currentUserId) return;
    try {
      await dismissNotification(currentUserId, notifId);
      setNotifications(prev => prev.filter(n => n.id !== notifId));
    } catch (err) {
      console.error(err);
    }
  };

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

  const fallbackMembers: MemberItem[] = [
    { name: 'Lara Moon', role: 'Lab Lead', is_me: false },
    { name: 'Emma Wilson', role: 'Researcher', is_me: false },
    { name: 'James Taylor', role: 'ML Engineer', is_me: false },
    { name: 'Michael Park', role: 'PhD Student', is_me: false },
  ];

  const members = membersProp && membersProp.length > 0 ? membersProp : fallbackMembers;

  // Split using real backend data:
  // - Reviewer tab: papers where current user appears in the reviewers list
  // - Author tab: papers where current user appears in the authors list
  // - Papers where user is neither author nor reviewer are NOT shown
  const reviewerPapers = allPapers
    .filter((p) => {
      const isReviewer = currentUserId
        ? p.reviewers.some((r) => r.id === currentUserId)
        : p.reviewers.some((r) => r.name === currentUserName);
      return isReviewer && p.title.toLowerCase().includes(searchTerm.toLowerCase());
    })
    .map((p) => ({ ...p, role: 'reviewer' as const }));

  const authorPapers = allPapers
    .filter(
      (p) =>
        ((currentUserId ? p.author_ids?.includes(currentUserId) : false) || p.authors.includes(currentUserName)) &&
        p.title.toLowerCase().includes(searchTerm.toLowerCase())
    )
    .map((p) => ({ ...p, role: 'author' as const }));

  const reviewerPaperIds = allPapers
    .filter((p) => currentUserId ? p.reviewers.some((r) => r.id === currentUserId) : p.reviewers.some((r) => r.name === currentUserName))
    .map((p) => p.id);

  const authorPaperIds = allPapers
    .filter((p) => ((currentUserId ? p.author_ids?.includes(currentUserId) : false) || p.authors.includes(currentUserName)))
    .map((p) => p.id);

  const basePapers = paperView === 'reviewer' ? reviewerPapers : authorPapers;
  const allRounds = Array.from(new Set(basePapers.map((p) => getPaperRound(p)))).sort((a, b) => a - b);
  const activePapers = filterRound === null
    ? basePapers
    : basePapers.filter((p) => getPaperRound(p) === filterRound);

  useEffect(() => {
    setFilterRound(null);
  }, [paperView]);

  useEffect(() => {
    if (filterRound !== null && !allRounds.includes(filterRound)) {
      setFilterRound(null);
    }
  }, [allRounds, filterRound]);

  if (!mounted) return null;

  const globalNotifications = notifications.filter((n) => {
    if (!n.paper_id) return true;
    return !activePapers.some(p => p.id === n.paper_id);
  });

  return (
    <div
      className="flex-1 w-full min-h-full transition-colors duration-300 relative"
      style={{ color: theme.text }}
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
        {globalNotifications.length > 0 && (
          <div className="mb-6 flex flex-col gap-2">
            {globalNotifications.map((notif) => (
              <div
                key={notif.id}
                className="bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200 px-4 py-3 rounded-xl flex items-start gap-3 shadow-sm transition-all"
              >
                <div className="mt-0.5">
                  <Bell size={16} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">Notification</p>
                  <p className="text-xs opacity-90">{notif.message}</p>
                </div>
                <button
                  onClick={() => handleDismissNotification(notif.id)}
                  className="text-blue-500 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-200 transition-colors"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="mb-8">
          <LabHeader
            labId={labId}
            labName={labName}
            labDefinition={labDefinition}
            showNewPaper={false}
            theme={theme}
            darkMode={darkMode}
            onBack={onBack}
            memberCount={members.length}
            paperCount={allPapers.length}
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
                  <div className="flex items-center gap-2 mb-6 flex-wrap">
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
                        All ({basePapers.length})
                      </button>
                      {allRounds.map((r) => {
                        const count = basePapers.filter((p) => getPaperRound(p) === r).length;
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
                    <>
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
                        {searchTerm === '' && (
                          <button
                            onClick={() => setShowNewPaper(true)}
                            className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed p-6 text-center shadow-sm transition duration-200 hover:-translate-y-[2px] group"
                            style={{ borderColor: theme.border, backgroundColor: 'transparent' }}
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
                              style={{ backgroundColor: theme.surface, color: theme.text, border: `1px solid ${theme.border}` }}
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

                        {/* Paper Cards */}
                        {activePapers.map((paper) => (
                          <PaperCard
                            key={paper.id}
                            title={paper.title}
                            status={paper.status}
                            round={getPaperRound(paper)}
                            collaborators={paper.collaborators}
                            collaboratorsLabel="Authors"
                            lastEdited={paper.lastEdited}
                            theme={theme}
                            darkMode={darkMode}
                            attendeeNotifications={notifications.filter(n => n.paper_id === paper.id)}
                            onDismissNotification={handleDismissNotification}
                            suspended={false}
                            onClick={() => setSelectedPaper(paper)}
                          />
                        ))}
                      </div>
                      
                      {activePapers.length === 0 && searchTerm !== '' && (
                        <div className="text-center py-16" style={{ color: theme.muted }}>
                          <p>No papers match the search term "{searchTerm}".</p>
                        </div>
                      )}
                    </>
                  )}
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
                            {member.name} {member.is_me && <span className="text-xs opacity-60 ml-1">(Me)</span>}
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

              {activeTab === 'calendar' && (
                <LabCalendar
                  focusVersion={calendarFocusVersion}
                  role="reviewer"
                  labId={labId}
                  reviewerId={currentUserId ?? undefined}
                  userName={currentUserName}
                  authorPaperIds={authorPaperIds}
                  reviewerPaperIds={reviewerPaperIds}
                  theme={theme}
                  darkMode={darkMode}
                />
              )}

              {activeTab === 'activity' && (
                <LabActivity
                  labId={labId}
                  mode="attendee"
                  currentUserId={currentUserId ?? 'anonymous-user'}
                />
              )}

              {activeTab === 'settings' && (
                <div className="space-y-8 max-w-xl">
                  <div className="space-y-3">
                    <h3 className="text-base font-semibold" style={{ color: theme.text }}>
                      Lab Description
                    </h3>
                    <p className="text-sm rounded-xl border px-3 py-3" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted, color: theme.muted }}>
                      {labDefinition || <span className="italic">No description set.</span>}
                    </p>
                  </div>

                  <div>
                    <h3 className="text-base font-semibold mb-4" style={{ color: theme.text }}>
                      Venues
                    </h3>
                    <VenuesSection theme={theme} labId={labId} />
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
          setAllPapers((prev) =>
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
                    collaborators: updated.authors,
                    round: getPaperRound({ round: updated.round ?? p.round }),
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
                  venue_id: updated.venue_id ?? null,
                  round: getPaperRound({ round: updated.round ?? prev.round }),
                }
              : prev
          );
        }}
      />

      <NewPaperModal
        open={showNewPaper}
        onClose={() => setShowNewPaper(false)}
        labId={labId}
        currentUserName={currentUserName}
        onCreated={(paper) => {
          setAllPapers((prev) => {
            const nextPaper = {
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
              collaborators: paper.authors,
              role: 'author' as const,
              lastEdited: 'just now',
              round: getPaperRound({ round: paper.round }),
              members: members.map(m => ({ name: m.name, user_id: m.user_id || m.name })),
            };

            const existingIndex = prev.findIndex((p) => p.id === paper.id);
            if (existingIndex === -1) {
              return [...prev, nextPaper];
            }

            const updated = [...prev];
            updated[existingIndex] = { ...updated[existingIndex], ...nextPaper };
            return updated;
          });
        }}
      />
    </div>
  );
}
