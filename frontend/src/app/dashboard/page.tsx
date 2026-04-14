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
  createLab,
  joinLab,
  switchLab,
  type MyLabsResponse,
  type UserRole,
} from '@/hooks/useLabApi';
import { useLab } from '@/context/LabContext';

type ModalStep = 'choose' | 'create' | 'join';

export default function DashboardPage() {
  const { resolvedTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();

  const [mounted, setMounted] = useState(false);
  const { labData: myLabs, refreshLabData, loading: contextLoading } = useLab();
  const [showModal, setShowModal] = useState(false);
  const [modalStep, setModalStep] = useState<ModalStep>('choose');
  const [labName, setLabName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [actionError, setActionError] = useState('');
  const [isActionLoading, setIsActionLoading] = useState(false);

  const navigateToRoleLab = (role: UserRole) => {
    setIsNavigating(true);
    router.replace(role === 'host' ? '/dashboard/lab/host' : '/dashboard/lab/attendee');
  };

  useEffect(() => {
    setMounted(true);
    if (contextLoading) return;

    if (!myLabs) {
      if (process.env.NODE_ENV === 'development') {
        const bypass = async () => {
          try {
            const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000';
            const res = await fetch(`${API_BASE}/labs/dev-login`, { method: 'POST', credentials: 'include' });
            if (!res.ok) throw new Error('Bypass failed');
            await refreshLabData();
          } catch (e) {
            setShowModal(true);
            setModalStep('choose');
          }
        };
        bypass();
      } else {
        // Production: show login/choose if no labs
        setShowModal(true);
        setModalStep('choose');
      }
      return;
    }

    const hasAnyLab = Boolean(myLabs.hosted_lab) || myLabs.joined_labs.length > 0;
    if (!hasAnyLab) {
      setShowModal(true);
      setModalStep('choose');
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

  const handleCreateLab = async () => {
    if (!labName.trim() || isActionLoading) return;
    setIsActionLoading(true);
    setActionError('');

    try {
      await createLab(labName.trim());
      await refreshLabData();
      setShowModal(false);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Failed to create lab.');
    } finally {
      setIsActionLoading(false);
    }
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
            {modalStep === 'choose' ? (
              <div className="space-y-6">
                <div className="text-center space-y-2">
                  <h2 className="text-2xl font-bold tracking-tight">Welcome to Overleaf AI</h2>
                  <p className="text-sm opacity-60">Choose how you'd like to participate in research.</p>
                </div>
                
                <div className="grid gap-4">
                  {/* Host Option */}
                  <button
                    type="button"
                    onClick={() => { setActionError(''); setModalStep('create'); }}
                    className="group relative flex flex-col items-start p-5 rounded-3xl border transition-all hover:scale-[1.02] active:scale-[0.98] text-left"
                    style={{ borderColor: theme.border, backgroundColor: theme.innerBg }}
                  >
                    <div 
                      className="w-10 h-10 rounded-2xl flex items-center justify-center mb-4 transition-colors group-hover:scale-110 duration-300"
                      style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}
                    >
                      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                      </svg>
                    </div>
                    <span className="text-lg font-bold">Create a Research Lab</span>
                    <p className="text-xs opacity-60 mt-1 leading-relaxed">
                      Start your own workspace, manage team members, and lead your scientific research.
                    </p>
                    <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                       <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                      </svg>
                    </div>
                  </button>

                  {/* Attendee Option */}
                  <button
                    type="button"
                    onClick={() => { setActionError(''); setModalStep('join'); }}
                    className="group relative flex flex-col items-start p-5 rounded-3xl border transition-all hover:scale-[1.02] active:scale-[0.98] text-left"
                    style={{ borderColor: theme.border, backgroundColor: theme.innerBg }}
                  >
                    <div 
                      className="w-10 h-10 rounded-2xl flex items-center justify-center mb-4 transition-colors group-hover:scale-110 duration-300"
                      style={{ backgroundColor: theme.chipBgAttendee, color: theme.tertiary }}
                    >
                      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                      </svg>
                    </div>
                    <span className="text-lg font-bold">Join an Existing Lab</span>
                    <p className="text-xs opacity-60 mt-1 leading-relaxed">
                      Collaborate with other researchers and contribute to ongoing laboratory projects.
                    </p>
                    <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                       <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                      </svg>
                    </div>
                  </button>
                </div>

                <div className="pt-2 border-t flex items-center justify-between opacity-50" style={{ borderColor: theme.border }}>
                  <div className="flex items-center gap-2">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span className="text-[10px] font-medium uppercase tracking-wider">Your role is permanent after choice</span>
                  </div>
                  <button 
                    onClick={() => router.push('/')}
                    className="text-[10px] font-bold uppercase tracking-widest hover:underline"
                  >
                    Back to Home
                  </button>
                </div>
              </div>
            ) : null}

            {modalStep === 'create' ? (
              <div className="space-y-4">
                <h2 className="text-xl font-semibold">Create Lab</h2>
                <input
                  type="text"
                  value={labName}
                  onChange={(e) => setLabName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateLab()}
                  placeholder="Lab name"
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                  style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text }}
                />
                <div className="flex gap-3 justify-end pt-2">
                  <button
                    type="button"
                    className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                    style={{ color: theme.muted }}
                    onClick={() => setModalStep('choose')}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="flex-[2] rounded-xl px-4 py-2.5 text-sm font-bold transition-all hover:opacity-90 active:scale-[0.98]"
                    style={{ backgroundColor: theme.primary, color: 'white' }}
                    disabled={isActionLoading || !labName.trim()}
                    onClick={handleCreateLab}
                  >
                    {isActionLoading ? 'Creating Lab...' : 'Create Laboratory'}
                  </button>
                </div>
              </div>
            ) : null}

            {modalStep === 'join' ? (
              <div className="space-y-4">
                <h2 className="text-xl font-semibold">Join Lab</h2>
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
                    onClick={() => {
                      if (myLabs && myLabs.role === 'attendee' && myLabs.joined_labs.length > 0) {
                        setShowModal(false);
                      } else {
                        setModalStep('choose');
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
