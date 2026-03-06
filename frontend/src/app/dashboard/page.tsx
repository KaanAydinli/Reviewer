'use client';

import { useTheme } from 'next-themes';
import LabsHeader from '@/components/dashboard/LabsHeader';
import HostLabsSection from '@/components/dashboard/HostLabsSection';
import AttendeeLabsSection from '@/components/dashboard/AttendeeLabsSection';
import { useEffect, useState } from 'react';
import { Leaf } from 'lucide-react';

export default function DashboardPage() {
  const { resolvedTheme } = useTheme();

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const darkMode = mounted ? resolvedTheme === 'dark' : false;

  // Matches landing page CSS variables exactly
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
      {/* Subtle ambient blobs — matching landing page */}
      <div className="fixed top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
        <div
          className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full blur-[120px]"
          style={{
            backgroundColor: darkMode ? 'rgba(71,161,65,0.08)' : 'rgba(71,161,65,0.06)',
          }}
        />
        <div
          className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full blur-[150px]"
          style={{
            backgroundColor: darkMode ? 'rgba(39,174,96,0.06)' : 'rgba(39,174,96,0.05)',
          }}
        />
        {/* Background Leaf — same as landing page */}
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{ opacity: darkMode ? 0.018 : 0.035 }}
        >
          <Leaf style={{ width: 700, height: 700, color: theme.text }} strokeWidth={0.5} />
        </div>
      </div>

      <section className="relative z-10 mx-auto w-full max-w-6xl px-6 py-10 flex-1">
        <LabsHeader theme={theme} darkMode={darkMode} />

        <div
          className="-mt-2 mb-4 h-px w-full"
          style={{ backgroundColor: theme.border, opacity: 0.6 }}
        />

        <div className="space-y-10">
          <HostLabsSection theme={theme} darkMode={darkMode} />

          <div className="h-px w-full" style={{ backgroundColor: theme.border, opacity: 0.6 }} />

          <AttendeeLabsSection theme={theme} darkMode={darkMode} />
        </div>
      </section>
    </main>
  );
}
