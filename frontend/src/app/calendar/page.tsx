'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import Navigation from '@/components/navigation/Navigation';
import { LabCalendar } from '@/components/lab/calendar/LabCalendar';

export default function CalendarPage() {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  const darkMode = resolvedTheme === 'dark';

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

  return (
    <>
      <Navigation />
      <div
        className="p-5 md:p-7"
        style={{
          minHeight: 'calc(100vh - 4rem)',
          backgroundColor: theme.bg,
        }}
      >
        <LabCalendar
          role="host"
          theme={theme}
          darkMode={darkMode}
          showCategoryFilters
        />
      </div>
    </>
  );
}
