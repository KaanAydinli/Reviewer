'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { listPapers, type Paper, type PaperStatus } from '@/lib/papers';
import { PaperCard } from './PaperCard';
import { NewPaperDialog } from './NewPaperDialog';
import { PapersGridSkeleton } from '@/components/ui/skeleton';

type Props = {
  labId: string;
  canCreate?: boolean;
  onSelect?: (paper: Paper) => void;
  /** When provided + role='attendee', the list is filtered to papers
   * the user is involved in. Hosts always see every paper. */
  currentUserId?: string;
  role?: 'host' | 'attendee';
  /** Optional pre-fetched papers from the parent so the tab can render
   * instantly instead of waiting for its own /papers round trip. */
  initialPapers?: Paper[] | null;
};

type Scope = 'reviewing' | 'authored';

const STATUS_FILTERS: { id: 'all' | PaperStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'WAITING_FOR_REVIEW', label: 'Awaiting' },
  { id: 'REVIEW_IN_PROGRESS', label: 'In Review' },
  { id: 'REVIEW_DONE', label: 'Rate' },
  { id: 'AI_REVIEW', label: 'AI Review' },
  { id: 'AI_CHECKLIST', label: 'Checklist' },
  { id: 'READY_TO_SUBMIT', label: 'Ready' },
];

export function PapersTab({
  labId,
  canCreate = true,
  onSelect,
  currentUserId,
  role = 'host',
  initialPapers,
}: Props) {
  const router = useRouter();
  const [papers, setPapers] = useState<Paper[] | null>(initialPapers ?? null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | PaperStatus>('all');
  const [roundFilter, setRoundFilter] = useState<'all' | number>('all');
  const [search, setSearch] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [scope, setScope] = useState<Scope>('reviewing');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const isAttendee = role === 'attendee';

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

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
    // Skip the initial fetch when the parent has already pre-loaded papers
    // for this lab — avoids a redundant round trip on first paint.
    if (initialPapers && initialPapers.length >= 0) {
      // Still kick a background refresh so the data is fresh, but don't
      // block the UI on it (papers state already populated).
      void reload();
      return;
    }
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
    // initialPapers is only consumed on first mount per labId; intentionally omitted
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labId]);

  // Background auto-fetch (5s) so changes from other users appear without
  // a manual refresh. Skipped when the tab is hidden to avoid wasted load.
  useEffect(() => {
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void reload();
    };
    const id = setInterval(tick, 5000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labId]);

  // Same-tab signal: when a paper is created/deleted elsewhere in the app
  // (e.g. the detail modal's delete button), refresh immediately instead of
  // waiting for the next poll.
  useEffect(() => {
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ paperId?: string; reason?: string }>).detail;
      if (detail?.reason === 'deleted' && detail.paperId) {
        // Optimistic local removal so the card disappears even before the
        // refetch resolves.
        setPapers((prev) => (prev ? prev.filter((p) => p.id !== detail.paperId) : prev));
      }
      void reload();
    };
    window.addEventListener('papers:changed', onChanged);
    return () => window.removeEventListener('papers:changed', onChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labId]);

  // Dedupe by id — the optimistic insert after createPaper can overlap
  // with the next poll, briefly producing two copies of the same row.
  const dedupedPapers = papers
    ? Array.from(new Map(papers.map((p) => [p.id, p])).values())
    : null;

  // Base filter (everything except round) — used to derive available rounds
  const baseFiltered = (dedupedPapers ?? []).filter((p) => {
    const matchesSearch =
      !search.trim() ||
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      p.overleaf_url.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (isAttendee && currentUserId) {
      if (scope === 'reviewing') return p.reviewers.some((r) => r.user.id === currentUserId);
      return p.authors.some((a) => a.id === currentUserId);
    }
    if (filter !== 'all' && p.status !== filter) return false;
    return true;
  });

  const availableRounds = [...new Set(baseFiltered.map((p) => p.round))].sort((a, b) => a - b);

  // Reset roundFilter if it no longer exists in available rounds
  if (roundFilter !== 'all' && !availableRounds.includes(roundFilter as number)) {
    setRoundFilter('all');
  }

  const filtered = roundFilter === 'all'
    ? baseFiltered
    : baseFiltered.filter((p) => p.round === roundFilter);

  const handleOpen = (paper: Paper) => {
    if (onSelect) onSelect(paper);
    else router.push(`/dashboard/papers/${paper.id}`);
  };

  const reviewingCount = (dedupedPapers ?? []).filter(
    (p) => currentUserId && p.reviewers.some((r) => r.user.id === currentUserId),
  ).length;
  const authoredCount = (dedupedPapers ?? []).filter(
    (p) => currentUserId && p.authors.some((a) => a.id === currentUserId),
  ).length;

  return (
    <div className="space-y-5">
      {isAttendee && currentUserId && (
        <div className="inline-flex rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-100/60 dark:bg-neutral-900/60 p-1">
          {(
            [
              { id: 'reviewing' as const, label: 'Reviewing', count: reviewingCount },
              { id: 'authored' as const, label: 'Authored', count: authoredCount },
            ]
          ).map((tab) => {
            const active = scope === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScope(tab.id)}
                className={`rounded-xl px-4 py-1.5 text-sm font-medium transition ${
                  active
                    ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 shadow-sm'
                    : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                {tab.label}
                <span
                  className={`ml-2 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                    active
                      ? 'bg-primary/15 text-primary'
                      : 'bg-neutral-200/70 dark:bg-neutral-800/70 text-neutral-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {!isAttendee && (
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
          )}
          {availableRounds.length > 0 && (
            <select
              value={roundFilter}
              onChange={(e) =>
                setRoundFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
            >
              <option value="all">All rounds</option>
              {availableRounds.map((r) => (
                <option key={r} value={r}>Round {r}</option>
              ))}
            </select>
          )}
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

      {papers === null && !error && <PapersGridSkeleton />}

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
          {filtered.map((p) => {
            const myReviewer = isAttendee && currentUserId
              ? p.reviewers.find((r) => r.user.id === currentUserId)
              : undefined;
            return (
              <PaperCard
                key={p.id}
                paper={p}
                onOpen={() => handleOpen(p)}
                myDeadline={myReviewer?.deadline ?? null}
              />
            );
          })}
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
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('papers:changed', {
                detail: { paperId: paper.id, reason: 'created' },
              }),
            );
          }
          const isAuthor =
            !!currentUserId && paper.authors.some((a) => a.id === currentUserId);
          if (isAttendee && !isAuthor) {
            setToast({
              type: 'success',
              message:
                'Paper added. Only its authors and assigned reviewers can open the details.',
            });
            return;
          }
          handleOpen(paper);
        }}
        onFailed={(message) => setToast({ type: 'error', message })}
      />

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 max-w-sm">
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-sm shadow-lg backdrop-blur ${
              toast.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}
