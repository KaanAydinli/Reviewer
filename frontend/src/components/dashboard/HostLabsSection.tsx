'use client';

import { useRouter } from 'next/navigation';
import { LabRecord } from '@/hooks/useLabApi';
import InviteCodeBadge from '../ui/InviteCodeBadge';

const CARD_HEIGHT = 260;

interface HostLabsSectionProps {
  theme: any;
  darkMode: boolean;
  lab: LabRecord | null;
  onOpenLab?: () => void;
}

export default function HostLabsSection({ theme, darkMode, lab, onOpenLab }: HostLabsSectionProps) {
  const router = useRouter();

  if (!lab) return null;

  const openHostLab = () => {
    if (onOpenLab) {
      onOpenLab();
      return;
    }
    router.push('/dashboard/lab/host');
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      // Optional: feedback
    } catch {
      // ignore
    }
  };

  return (
    <section>
      <div className="mb-4">
        <span
          className="rounded-full border px-3 py-1 text-sm font-medium backdrop-blur-sm"
          style={{
            borderColor: darkMode ? 'rgba(59, 130, 246, 0.28)' : 'rgba(59, 130, 246, 0.20)',
            backgroundColor: theme.chipBgHost,
            color: theme.primary,
          }}
        >
          Host
        </span>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {/* Lab card */}
        <div className="relative" style={{ height: CARD_HEIGHT }}>
          <div
            className="absolute inset-x-0 top-0 h-[1.5px] rounded-t-3xl z-10 pointer-events-none"
            style={{
              background: `linear-gradient(to right, transparent, rgba(59, 130, 246, 0.55), transparent)`,
            }}
          />
          <div
            className="h-full cursor-pointer relative rounded-3xl border p-6 flex flex-col transition duration-200 hover:-translate-y-[2px] backdrop-blur-sm"
            onClick={openHostLab}
            style={{
              borderColor: theme.border,
              backgroundColor: theme.cardBg,
              boxShadow: darkMode
                ? '0 8px 30px rgba(0,0,0,0.30)'
                : '0 8px 30px rgba(44,62,80,0.07)',
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold" style={{ color: theme.text }}>
                  {lab.name}
                </h2>
                <p className="mt-1 text-xs leading-5 line-clamp-2" style={{ color: theme.muted }}>
                  {lab.definition}
                </p>
              </div>
              <span
                className="rounded-full px-2.5 py-0.5 text-xs font-medium flex-shrink-0"
                style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}
              >
                Active
              </span>
            </div>

            <div className="mt-4 grid gap-2 grid-cols-2">
              <div
                className="rounded-xl border px-3 py-2"
                style={{ borderColor: theme.border, backgroundColor: theme.innerBg }}
              >
                <div className="flex items-center gap-1.5" style={{ color: theme.secondary }}>
                   <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" /></svg>
                  <p className="text-xs font-medium">Papers</p>
                </div>
                <p className="mt-0.5 text-xs" style={{ color: theme.muted }}>
                  {lab.paper_count ?? 0} {lab.paper_count === 1 ? 'paper' : 'papers'}
                </p>
              </div>

              <div
                className="rounded-xl border px-3 py-2"
                style={{ borderColor: theme.border, backgroundColor: theme.innerBg }}
              >
                 <div className="flex items-center gap-1.5" style={{ color: theme.primary }}>
                   <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 20a6 6 0 0 0-12 0" /><circle cx="12" cy="10" r="4" /></svg>
                  <p className="text-xs font-medium">Members</p>
                </div>
                <p className="mt-0.5 text-xs" style={{ color: theme.muted }}>
                  {lab.member_count ?? 1} {lab.member_count === 1 ? 'researcher' : 'researchers'}
                </p>
              </div>
            </div>

            <div className="flex-1" />

            <div className="flex flex-col gap-2 mt-auto pt-4 border-t" style={{ borderColor: theme.border }}>
              <InviteCodeBadge text={lab.invite_code} theme={theme} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
