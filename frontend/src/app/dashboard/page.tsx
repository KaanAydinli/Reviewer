'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTheme } from 'next-themes';
import { Leaf } from 'lucide-react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import LabsHeader from '@/components/dashboard/LabsHeader';
import HostLabsSection from '@/components/dashboard/HostLabsSection';
import AttendeeLabsSection from '@/components/dashboard/AttendeeLabsSection';
import {
  joinLab,
  switchLab,
  type UserRole,
} from '@/hooks/useLabApi';
import { getCurrentUser } from '@/lib/api';
import { useLab } from '@/context/LabContext';

export default function DashboardPage() {
  const { resolvedTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();

  const [mounted, setMounted] = useState(false);
  const { labData: myLabs, refreshLabData, loading: contextLoading } = useLab();
  const [showModal, setShowModal] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [actionError, setActionError] = useState('');
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);

  const navigateToRoleLab = (role: UserRole) => {
    setIsNavigating(true);
    router.replace(role === 'host' ? '/dashboard/lab/host' : '/dashboard/lab/attendee');
  };

  useEffect(() => {
    setMounted(true);
    if (contextLoading) return;

    const loadUser = async () => {
      const user = await getCurrentUser();
      setIsAdminUser(Boolean(user?.is_admin));
    };

    loadUser();

    if (!myLabs) {
      // Show the join flow when user context is missing instead of auto-switching.
      setShowModal(true);
      return;
    }

    const hasAnyLab = Boolean(myLabs.hosted_lab) || myLabs.joined_labs.length > 0;
    if (!hasAnyLab) {
      setShowModal(true);
      return;
    }

    // Always redirect host - they only have one lab
    if (myLabs.role === 'host') {
      navigateToRoleLab('host');
    }
  }, [contextLoading, myLabs, refreshLabData, router]);

  const selectedLabId = useMemo(() => {
    if (!myLabs) return null;
    if (myLabs.selected_lab_id) return myLabs.selected_lab_id;
    if (myLabs.hosted_lab) return myLabs.hosted_lab.id;
    return myLabs.joined_labs[0]?.id ?? null;
  }, [myLabs]);

  const openCurrentLab = () => {
    if (!myLabs || !selectedLabId) return;
    navigateToRoleLab(myLabs.role);
  };

  const handleJoinLab = async () => {
    if (!inviteCode.trim() || isActionLoading) return;
    setIsActionLoading(true);
    setActionError('');

    try {
      await joinLab(inviteCode.trim());
      await refreshLabData();
      setShowModal(false);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Failed to join lab.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleSwitchLab = async (nextLabId: string) => {
    if (!myLabs || myLabs.role !== 'attendee' || !nextLabId) return;
    setIsNavigating(true);
    try {
      await switchLab(nextLabId);
      await refreshLabData();
      // Redirect to the lab view immediately to make the transition clear
      router.push('/dashboard/lab/attendee');
    } catch {
      setIsNavigating(false);
    }
  };

  const darkMode = mounted ? resolvedTheme === 'dark' : false;

  const theme = {
    bg: darkMode ? '#0e1116' : '#fafbfc',
    surface: darkMode ? '#131722' : '#f8fafb',
    text: darkMode ? '#f5f7fa' : '#2c3e50',
    muted: darkMode ? '#a7b0c0' : '#7f8c8d',
    border: darkMode ? 'rgba(42,49,66,0.85)' : 'rgba(221,228,234,0.9)',
    primary: '#47a141',
    secondary: '#27ae60',
    tertiary: '#0f766e',
    chipBgHost: darkMode ? 'rgba(71,161,65,0.12)' : 'rgba(71,161,65,0.07)',
    chipBgAttendee: darkMode ? 'rgba(15,118,110,0.14)' : 'rgba(15,118,110,0.07)',
    hoverHost: darkMode ? 'rgba(71,161,65,0.07)' : 'rgba(71,161,65,0.04)',
    hoverAttendee: darkMode ? 'rgba(15,118,110,0.09)' : 'rgba(15,118,110,0.04)',
    danger: '#e74c3c',
    cardBg: darkMode ? 'rgba(19,23,34,0.70)' : 'rgba(248,250,251,0.80)',
    innerBg: darkMode ? 'rgba(14,17,22,0.50)' : 'rgba(255,255,255,0.55)',
  };

  const [sortOrder, setSortOrder] = useState<'name' | 'recent'>('recent');
  const [isNavigating, setIsNavigating] = useState(false);
  const searchParams = useSearchParams();
  const viewSelector = searchParams.get('view') === 'selector';

  const sortedJoinedLabs = useMemo(() => {
    if (!myLabs || !myLabs.joined_labs) return [];
    const labs = [...myLabs.joined_labs];
    if (sortOrder === 'name') {
      return labs.sort((a, b) => a.name.localeCompare(b.name));
    }
    return labs; // Default / recent (API usually returns recent first)
  }, [myLabs, sortOrder]);

  const totalCount = myLabs ? (myLabs.role === 'host' ? 1 : myLabs.joined_labs.length) : 0;

  useEffect(() => {
    if (!myLabs || !mounted) return;

    if (myLabs.role === 'host' && pathname === '/dashboard') {
      router.replace('/dashboard/lab/host');
    } else if (myLabs.role === 'attendee' && myLabs.selected_lab_id && pathname === '/dashboard' && !viewSelector) {
      router.replace('/dashboard/lab/attendee');
    }
  }, [myLabs, pathname, mounted, router, viewSelector]);

  if (!mounted || contextLoading || isNavigating) {
    return (
      <main
        className="flex-1 transition-colors duration-300 flex flex-col relative"
        style={{ color: theme.text }}
      >
        <div className="relative z-10 mx-auto w-full max-w-6xl px-6 py-10 flex-1 flex flex-col items-center justify-center">
           <Leaf className="w-10 h-10 text-primary animate-pulse mb-6" style={{ filter: 'drop-shadow(0 0 15px rgba(71,161,65,0.4))' }} />
           <p className="text-sm font-medium tracking-wide opacity-50 uppercase">Syncing workspace</p>
        </div>
      </main>
    );
  }

  // If we reach here and have no myLabs, we must show the modal.
  // The main render below will handle the layout shell.


  return (
    <main
      className="flex-1 transition-colors duration-300 flex flex-col relative"
      style={{ color: theme.text }}
    >
      <section className="relative z-10 mx-auto w-full max-w-6xl px-6 py-10 flex-1">
        <LabsHeader
          theme={theme}
          darkMode={darkMode}
          totalLabs={totalCount}
          onSort={() => setSortOrder((prev) => (prev === 'name' ? 'recent' : 'name'))}
        />

        {isAdminUser ? (
          <div className="-mt-3 mb-6 flex justify-end">
            <button
              type="button"
              onClick={() => router.push('/dashboard/admin')}
              className="rounded-full border px-4 py-2 text-sm font-medium transition hover:opacity-80"
              style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text }}
            >
              Open Admin Panel
            </button>
          </div>
        ) : null}

        <div className="-mt-2 mb-4 h-px w-full" style={{ backgroundColor: theme.border, opacity: 0.6 }} />

        <div className="space-y-8">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm" style={{ color: theme.muted }}>
              {!myLabs
                ? 'Welcome! Join a lab to continue.'
                : myLabs.role === 'host'
                  ? 'You are hosting a lab.'
                  : 'You can join multiple labs.'}
            </p>

            {myLabs?.role === 'attendee' && myLabs.joined_labs.length > 1 ? (
              <select
                className="rounded-lg border px-3 py-1.5 text-xs"
                style={{
                  borderColor: theme.border,
                  backgroundColor: theme.innerBg,
                  color: theme.text,
                }}
                value={selectedLabId ?? ''}
                onChange={(e) => handleSwitchLab(e.target.value)}
              >
                {sortedJoinedLabs.map((lab) => (
                  <option key={lab.id} value={lab.id}>
                    {lab.name}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          {myLabs?.role === 'host' ? (
            <HostLabsSection
              theme={theme}
              darkMode={darkMode}
              lab={myLabs.hosted_lab}
              onOpenLab={openCurrentLab}
            />
          ) : (
            <AttendeeLabsSection
              theme={theme}
              darkMode={darkMode}
              labs={sortedJoinedLabs}
              onOpenLab={openCurrentLab}
              onJoinLab={() => {
                setActionError('');
                setInviteCode('');
                setShowModal(true);
              }}
            />
          )}
        </div>
      </section>

      {showModal ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div
            className="w-full max-w-md rounded-2xl border p-5"
            style={{ borderColor: theme.border, backgroundColor: theme.cardBg, color: theme.text }}
          >
            <div className="space-y-4">
              <div className="text-center space-y-2">
                <h2 className="text-2xl font-bold tracking-tight">Join a Research Lab</h2>
                <p className="text-sm opacity-60">Enter an invite code to access your assigned workspace.</p>
              </div>

              <div className="space-y-4">
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleJoinLab()}
                  placeholder="Enter invite code or paste link"
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                  style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text }}
                />
                <div className="flex gap-3 justify-end pt-2">
                  <button
                    type="button"
                    className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                    style={{ color: theme.muted }}
                    onClick={() => setShowModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="flex-[2] rounded-xl px-4 py-2.5 text-sm font-bold transition-all hover:opacity-90 active:scale-[0.98]"
                    style={{ backgroundColor: theme.tertiary, color: 'white' }}
                    disabled={isActionLoading || !inviteCode.trim()}
                    onClick={handleJoinLab}
                  >
                    {isActionLoading ? 'Joining...' : 'Join Lab'}
                  </button>
                </div>
              </div>

              {actionError ? (
                <p className="mt-4 text-sm" style={{ color: theme.danger }}>
                  {actionError}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
