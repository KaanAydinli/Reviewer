'use client';

import { useRouter } from 'next/navigation';

const CARD_HEIGHT = 260;

interface HostLabsSectionProps {
  theme: any;
  darkMode: boolean;
  onOpenLab?: () => void;
}

export default function HostLabsSection({ theme, darkMode, onOpenLab }: HostLabsSectionProps) {
  const router = useRouter();

  const openHostLab = () => {
    if (onOpenLab) {
      onOpenLab();
      return;
    }
    router.push('/dashboard/lab/host');
  };

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      alert(`${label} copied: ${text}`);
    } catch {
      alert('Could not copy to clipboard.');
    }
  };

  return (
    <section>
      <div className="mb-4">
        <span
          className="rounded-full border px-3 py-1 text-sm font-medium backdrop-blur-sm"
          style={{
            borderColor: darkMode ? 'rgba(71,161,65,0.28)' : 'rgba(71,161,65,0.20)',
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
              background: `linear-gradient(to right, transparent, rgba(71,161,65,0.55), transparent)`,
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
            <div
              className="absolute -top-3 right-4 flex h-7 min-w-[28px] items-center justify-center rounded-full px-2 text-xs font-semibold text-white"
              style={{ backgroundColor: theme.danger }}
            >
              2
            </div>

            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold" style={{ color: theme.text }}>
                  Bilsen
                </h2>
                <p className="mt-1 text-xs leading-5" style={{ color: theme.muted }}>
                  Hosted lab · paper review & scheduling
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
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
                  </svg>
                  <p className="text-xs font-medium">Papers</p>
                </div>
                <p className="mt-0.5 text-xs" style={{ color: theme.muted }}>
                  4 papers
                </p>
              </div>

              <div
                className="rounded-xl border px-3 py-2"
                style={{ borderColor: theme.border, backgroundColor: theme.innerBg }}
              >
                <div className="flex items-center gap-1.5" style={{ color: theme.primary }}>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M18 20a6 6 0 0 0-12 0" />
                    <circle cx="12" cy="10" r="4" />
                  </svg>
                  <p className="text-xs font-medium">Members</p>
                </div>
                <p className="mt-0.5 text-xs" style={{ color: theme.muted }}>
                  12 people
                </p>
              </div>
            </div>

            <div className="flex-1" />

            <div className="flex gap-2">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  copyToClipboard('BLSN-204', 'Lab code');
                }}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition hover:opacity-75"
                style={{
                  borderColor: theme.border,
                  backgroundColor: theme.innerBg,
                  color: theme.primary,
                }}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                  <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                </svg>
                Copy Code
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  copyToClipboard('BLSN-204', 'Invite link');
                }}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition hover:opacity-75"
                style={{
                  borderColor: theme.border,
                  backgroundColor: theme.innerBg,
                  color: theme.muted,
                }}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
                Invite
              </button>
            </div>
          </div>
        </div>

        {/* Create new lab */}
        <button
          className="flex flex-col items-center justify-center rounded-3xl border border-dashed p-6 text-center transition duration-200 hover:-translate-y-[2px]"
          style={{
            height: CARD_HEIGHT,
            borderColor: darkMode ? 'rgba(71,161,65,0.22)' : 'rgba(71,161,65,0.18)',
            backgroundColor: 'transparent',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = theme.hoverHost;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <div
            className="flex h-12 w-12 items-center justify-center rounded-full text-2xl font-light"
            style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}
          >
            +
          </div>
          <h3 className="mt-4 text-sm font-semibold" style={{ color: theme.text }}>
            Create New Lab
          </h3>
          <p className="mt-2 max-w-[180px] text-xs leading-5" style={{ color: theme.muted }}>
            Start a new research space for reviews and papers.
          </p>
        </button>
      </div>
    </section>
  );
}
