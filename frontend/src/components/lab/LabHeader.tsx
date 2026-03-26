export function LabHeader({
  labId,
  labName,
  labDefinition,
  showNewPaper = true,
  theme,
  darkMode,
}: {
  labId: string;
  labName?: string;
  labDefinition?: string;
  showNewPaper?: boolean;
  theme: any;
  darkMode: boolean;
}) {
  const resolvedLabName = labName || (labId === 'test' ? 'Bilsen AI Lab' : labId === 'r' ? 'Kadeh' : 'AI Lab');
  const resolvedDefinition =
    labDefinition ||
    'Leading research in artificial intelligence, machine learning, and computational linguistics.';

  return (
    <div className="glass-card rounded-3xl p-8 transition relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-primary/20 to-transparent opacity-80 shadow-sm" />
      <div className="flex w-full justify-between items-center relative z-10">
        <div>
          <h1 className="text-3xl font-semibold" style={{ color: theme.text }}>
            {resolvedLabName}
          </h1>

          <p className="mt-2" style={{ color: theme.muted }}>
            {resolvedDefinition}
          </p>

          {/* Stats */}
          <div className="flex gap-8 mt-6 text-sm">
            <div>
              <span className="text-xl font-semibold" style={{ color: theme.text }}>
                {labId === 'test' ? '24' : '3'}
              </span>
              <p style={{ color: theme.muted }}>Papers</p>
            </div>

            <div>
              <span className="text-xl font-semibold" style={{ color: theme.text }}>
                {labId === 'test' ? '12' : '8'}
              </span>
              <p style={{ color: theme.muted }}>Members</p>
            </div>

            <div>
              <span className="text-xl font-semibold" style={{ color: theme.text }}>
                {labId === 'test' ? '8' : '2'}
              </span>
              <p style={{ color: theme.muted }}>Active Projects</p>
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

        {/* Avatar */}
        <div
          className="w-24 h-24 rounded-2xl flex items-center justify-center text-white font-bold text-2xl shadow-lg"
          style={{
            background: `linear-gradient(135deg, ${theme.primary}, ${theme.secondary})`,
          }}
        >
          {labId === 'test' ? 'BA' : labId === 'r' ? 'KA' : 'AL'}
        </div>
      </div>
    </div>
  );
}
