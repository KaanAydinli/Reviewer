'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { useRouter } from 'next/navigation';
import { useLab } from '@/context/LabContext';
import { getCurrentUser } from '@/lib/api';
import { LabCalendar } from '@/components/lab/calendar/LabCalendar';
import { Leaf, X } from 'lucide-react';

export default function CalendarPage() {
  const { resolvedTheme } = useTheme();
  const { labData, loading } = useLab();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [focusVersion, setFocusVersion] = useState(0);

  useEffect(() => {
    setMounted(true);
    getCurrentUser().then((u) => {
      if (u?.id) setCurrentUserId(u.id);
    });
  }, []);

  // Refocus calendar when this tab becomes visible again
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setFocusVersion((v) => v + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  const darkMode = mounted ? resolvedTheme === 'dark' : false;

  const theme = {
    bg: darkMode ? '#0e1116' : '#fafbfc',
    surface: darkMode ? '#131722' : '#f8fafb',
    text: darkMode ? '#f5f7fa' : '#2c3e50',
    muted: darkMode ? '#a7b0c0' : '#7f8c8d',
    border: darkMode ? 'rgba(42,49,66,0.85)' : 'rgba(221,228,234,0.9)',
    primary: '#0ea5e9',
    secondary: '#3b82f6',
    tertiary: '#0369a1',
    chipBgHost: darkMode ? 'rgba(14,165,233,0.15)' : 'rgba(14,165,233,0.1)',
    chipBgAttendee: darkMode ? 'rgba(59,130,246,0.15)' : 'rgba(59,130,246,0.1)',
    hoverHost: darkMode ? 'rgba(14,165,233,0.1)' : 'rgba(14,165,233,0.05)',
    hoverAttendee: darkMode ? 'rgba(59,130,246,0.1)' : 'rgba(59,130,246,0.05)',
    danger: '#ef4444',
    cardBg: darkMode ? 'rgba(19,23,34,0.70)' : 'rgba(248,250,251,0.80)',
    innerBg: darkMode ? 'rgba(14,17,22,0.50)' : 'rgba(255,255,255,0.55)',
  };

  if (!mounted || loading) {
    return (
      <main className="flex-1 flex items-center justify-center" style={{ color: theme.text }}>
        <Leaf className="w-8 h-8 text-primary animate-pulse" style={{ filter: 'drop-shadow(0 0 12px rgba(14,165,233,0.4))' }} />
      </main>
    );
  }

  const isHost = labData?.role === 'host';
  const labId = isHost
    ? labData?.hosted_lab?.id
    : (labData?.selected_lab_id ?? labData?.joined_labs?.[0]?.id);

  if (!labId) {
    return (
      <main className="flex-1 flex items-center justify-center">
        <p className="text-sm" style={{ color: theme.muted }}>No lab found. Join or create a lab first.</p>
      </main>
    );
  }

  return (
    <main className="flex-1 flex flex-col" style={{ color: theme.text }}>
      <div className="flex items-center justify-end px-6 pt-5 pb-0 mx-auto w-full max-w-6xl">
        <button
          onClick={() => router.back()}
          className="flex items-center justify-center w-8 h-8 rounded-full border border-neutral-200 dark:border-neutral-700 bg-white/80 dark:bg-neutral-900/80 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:border-neutral-400 transition backdrop-blur-sm"
          title="Close"
        >
          <X size={15} />
        </button>
      </div>
      <div className="flex-1 mx-auto w-full max-w-6xl px-6 py-4">
        <LabCalendar
          focusVersion={focusVersion}
          role={isHost ? 'host' : 'reviewer'}
          labId={labId}
          reviewerId={isHost ? undefined : (currentUserId ?? undefined)}
          theme={theme}
          darkMode={darkMode}
        />
      </div>
    </main>
  );
}
