'use client';

import { useRouter } from 'next/navigation';
import { LabRecord, LabRecordPublic } from '@/hooks/useLabApi';

const CARD_HEIGHT = 260;

interface AttendeeLabsSectionProps {
  theme: any;
  darkMode: boolean;
  labs: (LabRecord | LabRecordPublic)[];
  onOpenLab?: () => void;
  onJoinLab?: () => void;
}

export default function AttendeeLabsSection({
  theme,
  darkMode,
  labs,
  onOpenLab,
  onJoinLab,
}: AttendeeLabsSectionProps) {
  const router = useRouter();

  const openAttendeeLab = () => {
    if (onOpenLab) {
      onOpenLab();
      return;
    }
    router.push('/dashboard/lab/attendee');
  };

  return (
    <section>
      <div className="mb-4">
        <span
          className="rounded-full border px-3 py-1 text-xs font-medium"
          style={{
            borderColor: darkMode ? 'rgba(71, 161, 65, 0.30)' : 'rgba(71, 161, 65, 0.25)',
            backgroundColor: theme.chipBgAttendee,
            color: theme.primary,
          }}
        >
          Attendee
        </span>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {labs.map((lab) => (
          <div key={lab.id} className="relative" style={{ height: CARD_HEIGHT }}>
            <div
              onClick={openAttendeeLab}
              className="h-full cursor-pointer relative rounded-2xl border p-6 flex flex-col transition-colors duration-150 hover:border-primary/40 shadow-xs"
              style={{
                borderColor: theme.border,
                backgroundColor: theme.cardBg,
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
                  style={{ backgroundColor: theme.chipBgAttendee, color: theme.tertiary }}
                >
                  Joined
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
                  <div className="flex items-center gap-1.5" style={{ color: theme.tertiary }}>
                     <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 20a6 6 0 0 0-12 0" /><circle cx="12" cy="10" r="4" /></svg>
                    <p className="text-xs font-medium">Members</p>
                  </div>
                  <p className="mt-0.5 text-xs" style={{ color: theme.muted }}>
                    {lab.member_count ?? 1} {lab.member_count === 1 ? 'member' : 'members'}
                  </p>
                </div>
              </div>

              <div className="flex-1" />
            </div>
          </div>
        ))}

        {/* Join lab */}
        <button
          onClick={onJoinLab}
          className="flex flex-col items-center justify-center rounded-2xl border border-dashed p-6 text-center transition-colors duration-150"
          style={{
            height: CARD_HEIGHT,
            borderColor: darkMode ? 'rgba(71, 161, 65, 0.30)' : 'rgba(71, 161, 65, 0.25)',
            backgroundColor: 'transparent',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = theme.hoverAttendee;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <div
            className="flex h-11 w-11 items-center justify-center rounded-full text-xl font-light"
            style={{ backgroundColor: theme.chipBgAttendee, color: theme.primary }}
          >
            +
          </div>
          <h3 className="mt-4 text-sm font-semibold" style={{ color: theme.text }}>
            Join Lab
          </h3>
          <p className="mt-2 max-w-[180px] text-xs leading-5" style={{ color: theme.muted }}>
            Enter an invitation code to join an existing academic lab.
          </p>
        </button>
      </div>
    </section>
  );
}
