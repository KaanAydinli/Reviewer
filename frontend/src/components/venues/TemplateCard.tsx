'use client';

import type { TemplateOut } from '@/lib/api';

type Props = {
  template: TemplateOut;
  onExtract: (id: number) => void;
  extracting?: boolean;
  theme: any;
};

export function TemplateCard({ template, onExtract, extracting = false, theme }: Props) {
  const shortUrl = template.git_url.replace('https://', '').replace('http://', '');

  return (
    <div
      className="glass-card rounded-2xl p-6 transition-all duration-300 flex flex-col h-full relative overflow-hidden shadow-sm"
      onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-2px)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; }}
    >
      <div className="flex justify-between items-start mb-4">
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-700">
          Template
        </span>
        {template.is_system && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
            System
          </span>
        )}
      </div>

      <h3 className="text-lg font-medium leading-snug mb-1" style={{ color: theme.text }}>
        {template.name}
      </h3>

      <p className="text-xs font-mono truncate mb-4" style={{ color: theme.muted }} title={template.git_url}>
        {shortUrl}
      </p>

      <div className="mt-auto pt-4 flex justify-between items-center" style={{ borderTop: `1px solid ${theme.border}` }}>
        <span className="text-xs" style={{ color: theme.muted }}>
          {new Date(template.created_at).toLocaleDateString()}
        </span>
        <button
          onClick={() => !extracting && onExtract(template.id)}
          disabled={extracting}
          className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl transition-all hover:opacity-80 active:scale-95 disabled:opacity-60"
          style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}
        >
          {extracting && (
            <span className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
          )}
          {extracting ? 'Extracting…' : 'Extract spec →'}
        </button>
      </div>
    </div>
  );
}
