'use client';

import { createPortal } from 'react-dom';
import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { X } from 'lucide-react';
import { LabCalendar } from '@/components/lab/calendar/LabCalendar';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  labId: string;
  role: 'host' | 'reviewer';
  reviewerId?: string;
};

export function CalendarOverlayModal({ isOpen, onClose, labId, role, reviewerId }: Props) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [focusVersion, setFocusVersion] = useState(0);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!isOpen) return;
    setFocusVersion((v) => v + 1);
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  if (!mounted || !isOpen) return null;

  const darkMode = resolvedTheme === 'dark';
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

  return createPortal(
    <div className="fixed inset-0 z-[200] flex flex-col" style={{ color: theme.text }}>
      {/* Blurred backdrop — blurs the real page content behind it */}
      <div
        className="absolute inset-0 backdrop-blur-md"
        style={{ backgroundColor: darkMode ? 'rgba(0,0,0,0.55)' : 'rgba(240,244,248,0.55)' }}
        onClick={onClose}
      />
      {/* Calendar content */}
      <div className="relative z-10 flex flex-col h-full overflow-auto">
        <div className="flex items-center justify-end px-6 pt-5 pb-0 mx-auto w-full max-w-6xl">
          <button
            onClick={onClose}
            className="flex items-center justify-center w-8 h-8 rounded-full border border-neutral-200 dark:border-neutral-700 bg-white/80 dark:bg-neutral-900/80 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:border-neutral-400 transition backdrop-blur-sm"
            title="Close"
          >
            <X size={15} />
          </button>
        </div>
        <div className="flex-1 mx-auto w-full max-w-6xl px-6 py-4">
          <LabCalendar
            focusVersion={focusVersion}
            role={role}
            labId={labId}
            reviewerId={reviewerId}
            theme={theme}
            darkMode={darkMode}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}
