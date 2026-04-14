import React from 'react';
import { ArrowLeft } from 'lucide-react';
import InviteCodeBadge from '../ui/InviteCodeBadge';

export function LabHeader({
  labId,
  labName,
  labDefinition,
  showNewPaper = true,
  theme,
  darkMode,
  inviteCode,
  onBack,
  paperCount = 0,
  memberCount = 0,
  projectCount = 0,
}: {
  labId: string;
  labName?: string;
  labDefinition?: string;
  showNewPaper?: boolean;
  theme: any;
  darkMode: boolean;
  inviteCode?: string;
  onBack?: () => void;
  paperCount?: number;
  memberCount?: number;
  projectCount?: number;
}) {
  const resolvedLabName = labName || (labId === 'test' ? 'Test Lab' : 'Research Lab');
  const resolvedDefinition = labDefinition || 'No description provided.';

  const [justCopied, setJustCopied] = React.useState(false);

  return (
    <div className="glass-card rounded-3xl p-8 transition relative overflow-hidden">
      {onBack && (
        <button
          onClick={onBack}
          className="mb-6 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest transition-all hover:opacity-70 group"
          style={{ color: theme.muted }}
        >
          <ArrowLeft size={14} className="transition-transform group-hover:-translate-x-1" />
          Back to Dashboard
        </button>
      )}
      <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-primary/20 to-transparent opacity-80 shadow-sm" />
      <div className="flex w-full justify-between items-center relative z-10">
        <div>
          <h1 className="text-3xl font-semibold" style={{ color: theme.text }}>
            {resolvedLabName}
          </h1>

          <p className="mt-2" style={{ color: theme.muted }}>
            {resolvedDefinition}
          </p>

          {/* Stats Cards */}
          <div className="flex flex-wrap gap-4 mt-8">
            <div 
              className="px-5 py-3 rounded-2xl border transition-all hover:scale-[1.02]"
              style={{ backgroundColor: theme.innerBg, borderColor: theme.border }}
            >
              <span className="text-xl font-bold block" style={{ color: theme.primary }}>
                {paperCount}
              </span>
              <p className="text-[10px] uppercase font-bold tracking-widest opacity-50">Papers</p>
            </div>

            <div 
              className="px-5 py-3 rounded-2xl border transition-all hover:scale-[1.02]"
              style={{ backgroundColor: theme.innerBg, borderColor: theme.border }}
            >
              <span className="text-xl font-bold block" style={{ color: theme.text }}>
                {memberCount}
              </span>
              <p className="text-[10px] uppercase font-bold tracking-widest opacity-50">Researchers</p>
            </div>

            <div 
              className="px-5 py-3 rounded-2xl border transition-all hover:scale-[1.02]"
              style={{ backgroundColor: theme.innerBg, borderColor: theme.border }}
            >
              <span className="text-xl font-bold block" style={{ color: theme.secondary }}>
                {projectCount}
              </span>
              <p className="text-[10px] uppercase font-bold tracking-widest opacity-50">Active Projects</p>
            </div>
          </div>

          {showNewPaper && (
            <div className="mt-6">
              <button
                className="px-6 py-2 rounded-xl transition shadow-sm font-medium"
                style={{ backgroundColor: theme.primary, color: 'white' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.opacity = '0.9';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.opacity = '1';
                }}
              >
                + New Paper
              </button>
            </div>
          )}
        </div>

        {/* Right side: Invite code and Avatar */}
        <div className="flex flex-col items-end gap-6">
          <div
            className="w-24 h-24 rounded-2xl flex items-center justify-center text-white font-bold text-2xl shadow-lg"
            style={{
              background: `linear-gradient(135deg, ${theme.primary}, ${theme.secondary})`,
            }}
          >
            {labName ? labName.substring(0, 2).toUpperCase() : 'AL'}
          </div>

          {inviteCode && (
            <InviteCodeBadge text={inviteCode} theme={theme} />
          )}
        </div>
      </div>
    </div>
  );
}
