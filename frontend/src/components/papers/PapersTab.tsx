'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { listPapers, type Paper, type PaperStatus } from '@/lib/papers';
import { PaperCard } from './PaperCard';
import { NewPaperDialog } from './NewPaperDialog';

type Props = {
  labId: string;
  canCreate?: boolean;
  onSelect?: (paper: Paper) => void;
};

const STATUS_FILTERS: { id: 'all' | PaperStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'WAITING_FOR_REVIEW', label: 'Awaiting' },
  { id: 'REVIEW_IN_PROGRESS', label: 'In Review' },
  { id: 'REVIEW_DONE', label: 'Rate' },
  { id: 'AI_REVIEW', label: 'AI Review' },
  { id: 'AI_CHECKLIST', label: 'Checklist' },
  { id: 'READY_TO_SUBMIT', label: 'Ready' },
];

export function PapersTab({ labId, canCreate = true, onSelect }: Props) {
  const router = useRouter();
  const [papers, setPapers] = useState<Paper[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | PaperStatus>('all');
  const [search, setSearch] = useState('');
  const [showNew, setShowNew] = useState(false);

  const reload = async () => {
    try {
      const data = await listPapers(labId);
      setPapers(data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load papers');
    }
  };

  useEffect(() => {
    let cancelled = false;
    listPapers(labId)
      .then((d) => {
        if (!cancelled) {
          setPapers(d);
          setError(null);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load papers');
      });
    return () => {
      cancelled = true;
    };
  }, [labId]);

  // Background polling so other users' changes appear without manual refresh
  useEffect(() => {
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void reload();
    };
    const id = setInterval(tick, 20000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labId]);

  const filtered = (papers ?? []).filter((p) => {
    const matchesStatus = filter === 'all' || p.status === filter;
    const matchesSearch =
      !search.trim() ||
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      p.overleaf_url.toLowerCase().includes(search.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const handleOpen = (paper: Paper) => {
    if (onSelect) onSelect(paper);
    else router.push(`/papers/${paper.id}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-1 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-100/60 dark:bg-neutral-900/60 p-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-xl px-3 py-1 text-xs font-medium transition ${
                filter === f.id
                  ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 shadow-sm'
                  : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search title or URL"
          className="w-full max-w-xs rounded-xl border border-neutral-200 dark:border-neutral-800 bg-transparent px-3 py-1.5 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      {error && (
        <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-300">
          {error}
        </p>
      )}

      {papers === null && !error && (
        <p className="text-sm text-neutral-500">Loading papers…</p>
      )}

      {papers && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {canCreate && (
            <button
              type="button"
              onClick={() => setShowNew(true)}
              className="flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-transparent p-6 text-center transition hover:-translate-y-[2px] hover:border-primary"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-neutral-300 dark:border-neutral-700 text-lg font-light">
                +
              </span>
              <span className="text-sm font-medium">New paper</span>
              <span className="text-xs text-neutral-500">Paste an Overleaf URL</span>
            </button>
          )}
          {filtered.map((p) => (
            <PaperCard key={p.id} paper={p} onOpen={() => handleOpen(p)} />
          ))}
        </div>
      )}

      {papers && filtered.length === 0 && !canCreate && (
        <p className="text-center text-sm text-neutral-500">No papers match your filters.</p>
      )}

      <NewPaperDialog
        open={showNew}
        labId={labId}
        onClose={() => setShowNew(false)}
        onCreated={(paper) => {
          setPapers((prev) => (prev ? [paper, ...prev] : [paper]));
          handleOpen(paper);
        }}
      />
    </div>
  );
}
