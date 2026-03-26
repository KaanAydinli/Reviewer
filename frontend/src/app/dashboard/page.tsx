'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTheme } from 'next-themes';
import { Leaf } from 'lucide-react';
import { useRouter } from 'next/navigation';
import LabsHeader from '@/components/dashboard/LabsHeader';
import HostLabsSection from '@/components/dashboard/HostLabsSection';
import AttendeeLabsSection from '@/components/dashboard/AttendeeLabsSection';

type UserRole = 'host' | 'attendee';
type LabRecord = { id: string; name: string; host_id: string; invite_code: string };
type MyLabsResponse = {
  role: UserRole;
  hosted_lab: LabRecord | null;
  joined_labs: LabRecord[];
  selected_lab_id: string | null;
};

type ModalStep = 'choose' | 'create' | 'join';

const USER_ID_KEY = 'dashboardUserId';
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000';

export default function DashboardPage() {
  const { resolvedTheme } = useTheme();
  const router = useRouter();

  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [myLabs, setMyLabs] = useState<MyLabsResponse | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [modalStep, setModalStep] = useState<ModalStep>('choose');
  const [labName, setLabName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [actionError, setActionError] = useState('');
  const [isActionLoading, setIsActionLoading] = useState(false);

  const getUserId = () => {
    const stored = window.localStorage.getItem(USER_ID_KEY);
    if (stored) return stored;

    const generated = 'demo-user';
    window.localStorage.setItem(USER_ID_KEY, generated);
    return generated;
  };

  const fetchMyLabs = async (): Promise<MyLabsResponse> => {
    const userId = getUserId();
    const res = await fetch(`${API_BASE_URL}/labs/my`, {
      credentials: 'include',
      headers: {
        'X-User-Id': userId,
      },
    });

    if (!res.ok) {
      throw new Error('Failed to load dashboard labs.');
    }

    return (await res.json()) as MyLabsResponse;
  };

  const navigateToRoleLab = (role: UserRole) => {
    const path = role === 'host' ? '/dashboard/lab/host' : '/dashboard/lab/attendee';
    router.replace(path);
  };

  useEffect(() => {
    setMounted(true);

    const hydrate = async () => {
      try {
        const data = await fetchMyLabs();
        setMyLabs(data);

        const hasAnyLab = Boolean(data.hosted_lab) || data.joined_labs.length > 0;
        if (!hasAnyLab) {
          setShowModal(true);
          setModalStep('choose');
          return;
        }

        if (data.selected_lab_id) {
          navigateToRoleLab(data.role);
        }
      } catch {
        setShowModal(true);
        setModalStep('choose');
      } finally {
        setLoading(false);
      }
    };

    hydrate();
  }, []);

  const selectedLabId = useMemo(() => {
    if (!myLabs) return null;
    if (myLabs.selected_lab_id) return myLabs.selected_lab_id;
    if (myLabs.hosted_lab) return myLabs.hosted_lab.id;
    return myLabs.joined_labs[0]?.id ?? null;
  }, [myLabs]);

  const openCurrentLab = () => {
    if (!myLabs || !selectedLabId) return;
    const path = myLabs.role === 'host' ? '/dashboard/lab/host' : '/dashboard/lab/attendee';
    router.push(path);
  };

  const handleCreateLab = async () => {
    if (!labName.trim() || isActionLoading) return;

    setIsActionLoading(true);
    setActionError('');

    try {
      const res = await fetch(`${API_BASE_URL}/labs/create`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: getUserId(), name: labName.trim() }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.detail ?? 'Failed to create lab.');
      }

      const data = await fetchMyLabs();
      setMyLabs(data);
      setShowModal(false);

      if (data.selected_lab_id) {
        navigateToRoleLab(data.role);
      }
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
      const res = await fetch(`${API_BASE_URL}/labs/join`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: getUserId(),
          invite_code: inviteCode.trim(),
          display_name: getUserId(),
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.detail ?? 'Failed to join lab.');
      }

      const data = await fetchMyLabs();
      setMyLabs(data);
      setShowModal(false);

      if (data.selected_lab_id) {
        navigateToRoleLab(data.role);
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Failed to join lab.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleSwitchLab = async (nextLabId: string) => {
    if (!myLabs || myLabs.role !== 'attendee' || !nextLabId) return;

    const res = await fetch(`${API_BASE_URL}/labs/switch`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selected_lab_id: nextLabId }),
    });

    if (!res.ok) return;

    const data = await fetchMyLabs();
    setMyLabs(data);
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

  if (!mounted) return null;

  return (
    <main
      className="flex-1 transition-colors duration-300 flex flex-col relative overflow-hidden"
      style={{ backgroundColor: theme.bg, color: theme.text }}
    >
      <div className="fixed top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
        <div
          className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full blur-[120px]"
          style={{ backgroundColor: darkMode ? 'rgba(71,161,65,0.08)' : 'rgba(71,161,65,0.06)' }}
        />
        <div
          className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full blur-[150px]"
          style={{ backgroundColor: darkMode ? 'rgba(39,174,96,0.06)' : 'rgba(39,174,96,0.05)' }}
        />
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{ opacity: darkMode ? 0.018 : 0.035 }}
        >
          <Leaf style={{ width: 700, height: 700, color: theme.text }} strokeWidth={0.5} />
        </div>
      </div>

      <section className="relative z-10 mx-auto w-full max-w-6xl px-6 py-10 flex-1">
        <LabsHeader theme={theme} darkMode={darkMode} />

        <div className="-mt-2 mb-4 h-px w-full" style={{ backgroundColor: theme.border, opacity: 0.6 }} />

        {loading || !myLabs ? (
          <p className="text-sm" style={{ color: theme.muted }}>
            Loading your dashboard...
          </p>
        ) : (
          <div className="space-y-8">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm" style={{ color: theme.muted }}>
                Role is fixed by first action. {myLabs.role === 'host' ? 'You are hosting one lab.' : 'You can join multiple labs.'}
              </p>

              {myLabs.role === 'attendee' && myLabs.joined_labs.length > 1 ? (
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
                  {myLabs.joined_labs.map((lab) => (
                    <option key={lab.id} value={lab.id}>
                      {lab.name}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            {myLabs.role === 'host' ? (
              <HostLabsSection theme={theme} darkMode={darkMode} onOpenLab={openCurrentLab} />
            ) : (
              <AttendeeLabsSection theme={theme} darkMode={darkMode} onOpenLab={openCurrentLab} />
            )}
          </div>
        )}
      </section>

      {showModal ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div
            className="w-full max-w-md rounded-2xl border p-5"
            style={{ borderColor: theme.border, backgroundColor: theme.cardBg, color: theme.text }}
          >
            {modalStep === 'choose' ? (
              <div className="space-y-4">
                <h2 className="text-xl font-semibold">Choose Your First Action</h2>
                <p className="text-sm" style={{ color: theme.muted }}>
                  Role is assigned after your first lab action.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    className="rounded-xl border px-4 py-3 text-sm font-medium transition hover:opacity-85"
                    style={{ borderColor: theme.border, backgroundColor: theme.chipBgHost, color: theme.primary }}
                    onClick={() => {
                      setActionError('');
                      setModalStep('create');
                    }}
                  >
                    Create Lab
                  </button>
                  <button
                    type="button"
                    className="rounded-xl border px-4 py-3 text-sm font-medium transition hover:opacity-85"
                    style={{ borderColor: theme.border, backgroundColor: theme.chipBgAttendee, color: theme.tertiary }}
                    onClick={() => {
                      setActionError('');
                      setModalStep('join');
                    }}
                  >
                    Join Lab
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
                  placeholder="Lab name"
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                  style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text }}
                />
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    className="rounded-lg border px-3 py-1.5 text-xs"
                    style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.muted }}
                    onClick={() => setModalStep('choose')}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border px-3 py-1.5 text-xs"
                    style={{ borderColor: theme.border, backgroundColor: theme.chipBgHost, color: theme.primary }}
                    disabled={isActionLoading}
                    onClick={handleCreateLab}
                  >
                    {isActionLoading ? 'Creating...' : 'Create'}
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
                  placeholder="Invite code"
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                  style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.text }}
                />
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    className="rounded-lg border px-3 py-1.5 text-xs"
                    style={{ borderColor: theme.border, backgroundColor: theme.innerBg, color: theme.muted }}
                    onClick={() => setModalStep('choose')}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border px-3 py-1.5 text-xs"
                    style={{ borderColor: theme.border, backgroundColor: theme.chipBgAttendee, color: theme.tertiary }}
                    disabled={isActionLoading}
                    onClick={handleJoinLab}
                  >
                    {isActionLoading ? 'Joining...' : 'Join'}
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
