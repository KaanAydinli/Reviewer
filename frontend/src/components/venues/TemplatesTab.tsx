'use client';

import { useState, useEffect } from 'react';
import { Plus, ExternalLink, Trash2 } from 'lucide-react';
import { listTemplates, deleteTemplate } from '@/lib/api';
import type { TemplateOut, TemplateExtractOut } from '@/lib/api';
import { CreateTemplateModal } from './CreateTemplateModal';
import { TemplateDetailPanel } from './TemplateDetailPanel';

type Props = {
  theme: any;
  labId?: string;
};

const STATUS_BADGE: Record<TemplateOut['status'], { label: string; colors: string }> = {
  ready:   { label: 'Ready',   colors: 'bg-green-100 text-green-700' },
  pending: { label: 'Pending', colors: 'bg-amber-100 text-amber-700' },
  failed:  { label: 'Failed',  colors: 'bg-red-100 text-red-600' },
};

function overleafProjectUrl(gitUrl: string): string {
  const match = gitUrl.match(/git\.overleaf\.com\/([a-f0-9]+)/i);
  return match ? `https://www.overleaf.com/project/${match[1]}` : gitUrl;
}

export function TemplatesTab({ theme, labId }: Props) {
  const [templates, setTemplates] = useState<TemplateOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showRegister, setShowRegister] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateOut | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<Record<number, string>>({});

  useEffect(() => {
    setLoading(true);
    setError('');
    listTemplates(labId)
      .then(setTemplates)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [labId]);

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    setDeleteError((prev) => ({ ...prev, [id]: '' }));
    try {
      await deleteTemplate(id);
      setTemplates((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setDeleteError((prev) => ({
        ...prev,
        [id]: err instanceof Error ? err.message : 'Delete failed',
      }));
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreated = (t: TemplateExtractOut) => {
    setTemplates((prev) => [t, ...prev]);
    setShowRegister(false);
  };

  const handleFailed = () => {
    listTemplates(labId).then(setTemplates).catch(() => {});
  };

  return (
    <>
      <div className="flex items-center justify-between mb-5">
        <p className="text-sm" style={{ color: theme.muted }}>
          {templates.length} template{templates.length !== 1 ? 's' : ''}
        </p>
        <button
          onClick={() => setShowRegister(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all hover:opacity-80 active:scale-95"
          style={{ backgroundColor: theme.chipBgHost, color: theme.primary }}
        >
          <Plus size={13} />
          Register template
        </button>
      </div>

      {error && <p className="text-sm text-red-500 mb-4">{error}</p>}

      {loading ? (
        <div className="flex items-center justify-center py-16" style={{ color: theme.muted }}>
          <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin mr-3" />
          <span className="text-sm">Loading…</span>
        </div>
      ) : templates.length === 0 ? (
        <div className="py-12 text-center text-sm" style={{ color: theme.muted }}>
          No templates yet. Register one above.
        </div>
      ) : (
        <div className="space-y-3">
          {templates.map((t) => {
            const badge = STATUS_BADGE[t.status] ?? STATUS_BADGE.pending;
            const projectUrl = overleafProjectUrl(t.git_url);
            const err = deleteError[t.id];

            return (
              <div
                key={t.id}
                onClick={() => setSelectedTemplate(t)}
                className="flex items-center gap-4 rounded-2xl border px-5 py-4 cursor-pointer transition-shadow hover:shadow-md"
                style={{ borderColor: theme.border, backgroundColor: theme.surface }}
              >
                {/* Status badge */}
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${badge.colors}`}>
                  {badge.label}
                </span>

                {/* Name + meta */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate" style={{ color: theme.text }}>{t.name}</p>
                  <p className="text-[11px] font-mono truncate mt-0.5" style={{ color: theme.muted }}>
                    {t.git_url}
                  </p>
                  {err && <p className="text-[11px] mt-1 text-red-500">{err}</p>}
                </div>

                {/* System badge */}
                {t.is_system && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 shrink-0">
                    System
                  </span>
                )}

                {/* Overleaf link */}
                <a
                  href={projectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="p-1.5 rounded-lg transition-colors hover:bg-black/5 dark:hover:bg-white/5 shrink-0"
                  style={{ color: theme.muted }}
                  title="Open in Overleaf"
                >
                  <ExternalLink size={14} />
                </a>

                {/* Delete */}
                <button
                  onClick={(e) => { e.stopPropagation(); handleDelete(t.id); }}
                  disabled={deletingId === t.id}
                  className="p-1.5 rounded-lg transition-colors hover:bg-red-50 dark:hover:bg-red-950 shrink-0 disabled:opacity-40"
                  style={{ color: theme.danger ?? '#ef4444' }}
                  title="Delete template"
                >
                  {deletingId === t.id
                    ? <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    : <Trash2 size={14} />
                  }
                </button>
              </div>
            );
          })}
        </div>
      )}

      <CreateTemplateModal
        open={showRegister}
        theme={theme}
        labId={labId}
        onClose={() => setShowRegister(false)}
        onCreated={handleCreated}
        onFailed={handleFailed}
      />

      <TemplateDetailPanel
        template={selectedTemplate}
        onClose={() => setSelectedTemplate(null)}
        onStatusChange={(updated) => {
          setTemplates((prev) => prev.map((t) => t.id === updated.id ? updated : t));
          setSelectedTemplate(updated);
        }}
        onCreated={(t) => {
          setTemplates((prev) => [t, ...prev]);
          setSelectedTemplate(t);
        }}
        labId={labId}
        theme={theme}
      />
    </>
  );
}
