'use client';

export default function LabsHeader({ 
  theme, 
  darkMode, 
  totalLabs = 0,
  onSort
}: { 
  theme: any; 
  darkMode: boolean;
  totalLabs?: number;
  onSort?: () => void;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-4xl font-bold tracking-tight" style={{ color: theme.text }}>
          Labs
        </h1>
        <p className="mt-2 text-base" style={{ color: theme.muted }}>
          Manage research spaces, papers, and collaboration in a calm, structured workspace.
        </p>
      </div>

      <div className="flex items-center gap-3">
        <span
          className="rounded-full border px-3 py-2 text-sm backdrop-blur-sm"
          style={{
            borderColor: theme.border,
            backgroundColor: theme.innerBg,
            color: theme.muted,
          }}
        >
          {totalLabs} {totalLabs === 1 ? 'lab' : 'labs'}
        </span>

        <button
          onClick={onSort}
          className="rounded-full border px-3 py-2 text-sm transition hover:opacity-80 backdrop-blur-sm"
          style={{
            borderColor: theme.border,
            backgroundColor: theme.innerBg,
            color: theme.muted,
          }}
        >
          Sort by name
        </button>
      </div>
    </div>
  );
}
