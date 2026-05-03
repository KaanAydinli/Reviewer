'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTheme } from 'next-themes';
import { Leaf } from 'lucide-react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import LabsHeader from '@/components/dashboard/LabsHeader';
import HostLabsSection from '@/components/dashboard/HostLabsSection';
import AttendeeLabsSection from '@/components/dashboard/AttendeeLabsSection';
import {
  fetchMyLabs,
  joinLab,
  switchLab,
  type MyLabsResponse,
  type UserRole,
} from '@/hooks/useLabApi';
import { getPendingLabCode, clearPendingLabCode } from '@/lib/labInvite';

import { useLab } from '@/context/LabContext';

type ModalStep = 'join';


export default function DashboardPage() {
  const { resolvedTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();

  const [mounted, setMounted] = useState(false);
  const { labData: myLabs, refreshLabData, loading: contextLoading } = useLab();
  const [showModal, setShowModal] = useState(false);
  const [modalStep, setModalStep] = useState<ModalStep>('join');

  const [inviteCode, setInviteCode] = useState('');
  const [actionError, setActionError] = useState('');
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [isAutoJoining, setIsAutoJoining] = useState<boolean>(() => Boolean(getPendingLabCode()));

  const navigateToRoleLab = (role: UserRole) => {
    setIsNavigating(true);
    router.replace(role === 'host' ? '/dashboard/lab/host' : '/dashboard/lab/attendee');
  };

  // Auto-join via lab_code captured from a landing-page invite link
  // (e.g. https://.../#lab_code=12345). Runs once when myLabs first resolves.
  useEffect(() => {
    if (contextLoading || !myLabs) return;
    const code = getPendingLabCode();
    if (!code) {
      if (isAutoJoining) setIsAutoJoining(false);
      return;
    }

    if (myLabs.role === 'host') {
      // Hosts cannot join other labs; silently drop the invite.
      clearPendingLabCode();
      setIsAutoJoining(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        await joinLab(code);
        if (cancelled) return;
        await refreshLabData();
      } catch (error) {
        if (!cancelled) {
          setActionError(error instanceof Error ? error.message : 'Failed to auto-join lab.');
        }
      } finally {
        clearPendingLabCode();
        if (!cancelled) setIsAutoJoining(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextLoading, myLabs]);

  useEffect(() => {
    setMounted(true);
    if (contextLoading || isAutoJoining) return;

    if (!myLabs) {
      // API hasn't returned yet or the user truly has no account state
      setShowModal(true);
      setModalStep('join');
      return;
    }

    const hasAnyLab = Boolean(myLabs.hosted_lab) || myLabs.joined_labs.length > 0;

    if (!hasAnyLab) {
      // A newly-created host account has no lab yet — the admin needs to assign one.
      // Don't show the join modal in that case; a dedicated message renders instead.
      if (myLabs.role === 'attendee') {
        setShowModal(true);
        setModalStep('join');
      }
      // hosts just see the "waiting for admin" UI below
      return;
    }

    // Always redirect host — they only ever have one lab
    if (myLabs.role === 'host') {
      navigateToRoleLab('host');
    }
  }, [contextLoading, myLabs, router, isAutoJoining]);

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
    primary: '#3b82f6',
    secondary: '#2563eb',
    tertiary: '#1d4ed8',
    chipBgHost: darkMode ? 'rgba(59, 130, 246, 0.15)' : 'rgba(59, 130, 246, 0.08)',
    chipBgAttendee: darkMode ? 'rgba(37, 99, 235, 0.15)' : 'rgba(37, 99, 235, 0.08)',
    hoverHost: darkMode ? 'rgba(59, 130, 246, 0.08)' : 'rgba(59, 130, 246, 0.04)',
    hoverAttendee: darkMode ? 'rgba(37, 99, 235, 0.09)' : 'rgba(37, 99, 235, 0.04)',
    danger: '#ef4444',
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
    if (!myLabs || !mounted || isNavigating) return;

    if (myLabs.role === 'host' && pathname === '/dashboard') {
      setIsNavigating(true);
      router.replace('/dashboard/lab/host');
    } else if (
      myLabs.role === 'attendee' &&
      myLabs.selected_lab_id &&
      myLabs.joined_labs.length > 0 &&
      pathname === '/dashboard' &&
      !viewSelector
    ) {
      setIsNavigating(true);
      router.replace('/dashboard/lab/attendee');
    }
  }, [myLabs, pathname, mounted, router, viewSelector, isNavigating]);

  if (!mounted || contextLoading || isNavigating || isAutoJoining) {
    return (
      <main
        className="flex-1 transition-colors duration-300 flex flex-col relative"
        style={{ color: theme.text }}
      >
        <div className="relative z-10 mx-auto w-full max-w-6xl px-6 py-10 flex-1 flex flex-col items-center justify-center">
           <Leaf className="w-10 h-10 text-primary animate-pulse mb-6" style={{ filter: 'drop-shadow(0 0 15px rgba(71,161,65,0.4))' }} />
           <p className="text-sm font-medium tracking-wide opacity-50 uppercase">
             {isAutoJoining ? 'Joining lab' : 'Syncing workspace'}
           </p>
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
          onSort={() => setSortOrder(prev => prev === 'name' ? 'recent' : 'name')}
        />

        <div className="-mt-2 mb-4 h-px w-full" style={{ backgroundColor: theme.border, opacity: 0.6 }} />

        <div className="space-y-8">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm" style={{ color: theme.muted }}>
              {!myLabs ? 'Welcome! Get started by creating or joining a lab.' : (
                myLabs.role === 'host'
                  ? 'You are hosting a lab.'
                  : 'You can join multiple labs.'
              )}
            </p>

            {myLabs?.role === 'attendee' && myLabs?.joined_labs && myLabs.joined_labs.length > 1 ? (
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

          {/* Host with no lab assigned yet */}
          {myLabs?.role === 'host' && !myLabs.hosted_lab ? (
            <div className="flex flex-col items-center justify-center py-24 text-center space-y-4">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center border"
                style={{ borderColor: theme.border, backgroundColor: theme.innerBg }}
              >
                <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: theme.primary }}>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
              </div>
              <div className="space-y-1">
                <h3 className="font-semibold text-base" style={{ color: theme.text }}>Waiting for your lab</h3>
                <p className="text-sm max-w-xs" style={{ color: theme.muted }}>
                  Your host account is ready. An admin will assign a lab to you shortly.
                  Once assigned, you'll be redirected here automatically.
                </p>
              </div>
              <button
                onClick={() => refreshLabData()}
                className="text-xs font-medium px-4 py-2 rounded-xl border transition-colors"
                style={{ borderColor: theme.border, color: theme.muted }}
              >
                Check again
              </button>
            </div>
          ) : myLabs?.role === 'host' ? (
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
                setModalStep('join');
                setShowModal(true);
              }}
            />
          )}
        </div>
      </section>

      {/* Role selection modal — only shown when user has no lab yet */}
      {showModal ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div
            className="w-full max-w-md rounded-2xl border p-5"
            style={{ borderColor: theme.border, backgroundColor: theme.cardBg, color: theme.text }}
          >
            {modalStep === 'join' ? (
              <div className="space-y-4">
                <div className="text-center space-y-2 mb-2">
                  <h2 className="text-2xl font-bold tracking-tight">Join a Lab</h2>
                  <p className="text-sm opacity-60">Enter your invite code to join an existing research lab.</p>
                </div>
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleJoinLab()}
                  placeholder="Enter invite code"
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                  style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text }}
                />
                <div className="flex gap-3 justify-end pt-2">
                  <button
                    type="button"
                    className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                    style={{ color: theme.muted }}
                    onClick={() => {
                      if (myLabs && myLabs.role === 'attendee' && myLabs.joined_labs.length > 0) {
                        setShowModal(false);
                      } else {
                        router.push('/');
                      }
                    }}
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
                    {isActionLoading ? 'Joining...' : 'Join Laboratory'}
                  </button>
                </div>
              </div>
            ) : null}

            {actionError ? (
              <p className="mt-4 text-sm" style={{ color: theme.danger }}>
                {actionError}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </main>
  );
}
