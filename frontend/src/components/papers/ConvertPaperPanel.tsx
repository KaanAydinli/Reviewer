'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Download, Info, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import {
  anonymizeAnalysisPaper,
  convertAnalysisPaper,
  deleteConversionJob,
  getConversionDownloadUrl,
  getConversionJob,
  listConversionJobsForPaper,
  listVenues,
  type ConversionJobOut,
  type VenueOut,
} from '@/lib/api';
import type { Paper } from '@/lib/papers';

type Props = {
  paper: Paper;
};

// Venue map used for displaying names.
type VenueMap = Map<number, VenueOut>;

export function ConvertPaperPanel({ paper }: Props) {
  const [open, setOpen] = useState(false);
  const [venueMap, setVenueMap] = useState<VenueMap>(new Map());
  const [templateVenues, setTemplateVenues] = useState<VenueOut[]>([]);

  // All jobs for this paper (loaded + newly created)
  const [jobs, setJobs] = useState<ConversionJobOut[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);

  // Convert form
  const [targetVenueId, setTargetVenueId] = useState<number | ''>('');
  const [converting, setConverting] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);

  // Polling
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Scroll versions into view when a new job is added (not on initial load)
  const versionsRef = useRef<HTMLDivElement>(null);
  const prevJobCountRef = useRef(0);
  useEffect(() => {
    if (jobs.length > prevJobCountRef.current && prevJobCountRef.current > 0) {
      versionsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    prevJobCountRef.current = jobs.length;
  }, [jobs.length]);

  // ── Load on open ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    (async () => {
      setLoadingJobs(true);
      try {
        const [allVenues, existingJobs] = await Promise.all([
          listVenues(),
          listConversionJobsForPaper(paper.id),
        ]);
        if (cancelled) return;
        const map: VenueMap = new Map(allVenues.map((v) => [v.id, v]));
        setVenueMap(map);
        setTemplateVenues(allVenues.filter((v) => v.template_id != null));
        setJobs(existingJobs);
      } catch {
        // ignore load errors
      } finally {
        if (!cancelled) setLoadingJobs(false);
      }
    })();

    return () => { cancelled = true; };
  }, [open, paper.id]);

  // ── Poll running jobs ───────────────────────────────────────────────────
  const hasRunning = jobs.some((j) => j.status === 'running');

  useEffect(() => {
    if (!hasRunning) {
      if (pollingRef.current) clearInterval(pollingRef.current);
      pollingRef.current = null;
      return;
    }
    if (pollingRef.current) return; // already polling

    pollingRef.current = setInterval(async () => {
      const runningIds = jobs.filter((j) => j.status === 'running').map((j) => j.id);
      const updated = await Promise.all(runningIds.map((id) => getConversionJob(id).catch(() => null)));
      setJobs((prev) =>
        prev.map((j) => {
          const fresh = updated.find((u) => u?.id === j.id);
          return fresh ?? j;
        })
      );
    }, 4000);

    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
      pollingRef.current = null;
    };
  }, [hasRunning, jobs]);

  const sourceVenueId = paper.venue_id;
  const sourceVenueName =
    (sourceVenueId != null ? venueMap.get(sourceVenueId)?.name : null) ??
    (sourceVenueId != null ? `Venue #${sourceVenueId}` : 'Not set');

  // ── Convert ─────────────────────────────────────────────────────────────
  const convert = async () => {
    if (!targetVenueId) return;
    const target = templateVenues.find((v) => v.id === targetVenueId);
    if (!target?.template_id) return;
    if (!sourceVenueId) {
      setConvertError('This paper has no source venue assigned.');
      return;
    }
    setConvertError(null);
    setConverting(true);
    try {
      const job = await convertAnalysisPaper(paper.id, {
        source_venue_id: sourceVenueId,
        target_venue_id: target.id,
        target_template_id: target.template_id,
        output_mode: 'download_bundle',
      });
      setJobs((prev) => [job, ...prev]);
    } catch (e) {
      setConvertError(e instanceof Error ? e.message : 'Conversion failed');
    } finally {
      setConverting(false);
    }
  };

  // ── Anonymize ────────────────────────────────────────────────────────────
  const anonymize = async (venueId: number) => {
    try {
      const job = await anonymizeAnalysisPaper(paper.id, { venue_id: venueId, output_mode: 'download_bundle' });
      setJobs((prev) => [job, ...prev]);
    } catch (e) {
      // surface error via a synthetic failed job so it shows inline
      const errJob: ConversionJobOut = {
        id: Date.now(),
        paper_id: paper.id,
        triggered_by: '',
        triggered_at: new Date().toISOString(),
        status: 'failed',
        job_type: 'anonymize',
        source_venue_id: venueId,
        target_venue_id: venueId,
        errors: [e instanceof Error ? e.message : 'Anonymization failed'],
        warnings: [],
      };
      setJobs((prev) => [errJob, ...prev]);
    }
  };

  // ── Derived: group jobs into version rows ────────────────────────────────
  // One row per unique venue (original + each converted target).
  // For each row, show the latest convert job (if any) and latest anonymize job (if any).
  const versionRows = buildVersionRows(jobs, sourceVenueId, venueMap);

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-neutral-900 dark:text-neutral-100 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 transition-colors"
      >
        <span>Convert &amp; anonymize</span>
        {open ? <ChevronDown size={15} className="text-neutral-500" /> : <ChevronRight size={15} className="text-neutral-500" />}
      </button>

      {open && (
        <div className="border-t border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">

          {/* ── TOP: Convert form ─────────────────────────────────────────── */}
          <div className="px-4 py-4 space-y-3">
            <div>
              <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">Convert to another venue</p>
              <p className="text-xs text-neutral-500 mt-0.5">
                AI rewrites the LaTeX source to match the target venue&apos;s template. Returns a ZIP bundle.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">From</label>
                <div className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800/60 px-3 py-2 text-sm text-neutral-700 dark:text-neutral-300 truncate">
                  {sourceVenueName}
                </div>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">To</label>
                <select
                  value={targetVenueId}
                  onChange={(e) => { setTargetVenueId(e.target.value ? Number(e.target.value) : ''); setConvertError(null); }}
                  className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  <option value="">Select venue…</option>
                  {templateVenues.filter((v) => v.id !== sourceVenueId).map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {convertError && (
              <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">{convertError}</p>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!targetVenueId || converting}
                onClick={convert}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:opacity-90 disabled:opacity-50"
              >
                {converting ? <><Loader2 size={13} className="animate-spin" /> Converting…</> : 'Convert'}
              </button>
            </div>
          </div>

          {/* ── BOTTOM: Paper versions ────────────────────────────────────── */}
          <div ref={versionsRef} className="px-4 py-4 space-y-2">
            <p className="text-xs font-medium text-neutral-500 uppercase tracking-wider">Paper versions</p>

            {loadingJobs ? (
              <p className="text-xs text-neutral-400 flex items-center gap-1.5">
                <Loader2 size={11} className="animate-spin" /> Loading…
              </p>
            ) : versionRows.length === 0 ? (
              <p className="text-xs text-neutral-400">No versions yet. Convert or anonymize to get started.</p>
            ) : (
              versionRows.map((row) => (
                <VersionRow
                  key={row.venueId}
                  row={row}
                  onAnonymize={() => anonymize(row.venueId) as Promise<void>}
                  onDelete={async () => {
                    const ids = [row.latestConvertJob?.id, row.latestAnonJob?.id].filter(Boolean) as number[];
                    await Promise.all(ids.map(deleteConversionJob));
                    setJobs((prev) => prev.filter((j) => !ids.includes(j.id)));
                  }}
                />
              ))
            )}
          </div>

        </div>
      )}
    </div>
  );
}

// ── Version row helpers ─────────────────────────────────────────────────────

type VersionRow = {
  venueId: number;
  venueName: string;
  isOriginal: boolean;
  latestConvertJob?: ConversionJobOut;
  latestAnonJob?: ConversionJobOut;
};

function buildVersionRows(
  jobs: ConversionJobOut[],
  sourceVenueId: number | null | undefined,
  venueMap: VenueMap,
): VersionRow[] {
  const rows = new Map<number, VersionRow>();

  const venueName = (id: number | null | undefined) =>
    id != null ? (venueMap.get(id)?.name ?? `Venue #${id}`) : 'Unknown';

  // Seed with the original paper's venue if known.
  if (sourceVenueId != null) {
    rows.set(sourceVenueId, {
      venueId: sourceVenueId,
      venueName: venueName(sourceVenueId),
      isOriginal: true,
    });
  }

  // Process jobs newest-first so `.latestXJob` ends up being the most recent.
  for (const job of jobs) {
    if (job.job_type === 'convert' && job.target_venue_id != null) {
      const vid = job.target_venue_id;
      const existing = rows.get(vid);
      rows.set(vid, {
        venueId: vid,
        venueName: venueName(vid),
        isOriginal: vid === sourceVenueId,
        latestConvertJob: existing?.latestConvertJob ?? job,
        latestAnonJob: existing?.latestAnonJob,
      });
    } else if (job.job_type === 'anonymize' && job.target_venue_id != null) {
      const vid = job.target_venue_id;
      const existing = rows.get(vid);
      rows.set(vid, {
        venueId: vid,
        venueName: venueName(vid),
        isOriginal: vid === sourceVenueId,
        latestConvertJob: existing?.latestConvertJob,
        latestAnonJob: existing?.latestAnonJob ?? job,
      });
    }
  }

  // Original first, then sorted by name.
  return Array.from(rows.values()).sort((a, b) => {
    if (a.isOriginal) return -1;
    if (b.isOriginal) return 1;
    return a.venueName.localeCompare(b.venueName);
  });
}

// ── VersionRow component ────────────────────────────────────────────────────

function VersionRow({ row, onAnonymize, onDelete }: { row: VersionRow; onAnonymize: () => Promise<void>; onDelete: () => Promise<void> }) {
  const { latestConvertJob: cvt, latestAnonJob: anon } = row;
  const [anonBusy, setAnonBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [showCvtDetails, setShowCvtDetails] = useState(false);
  const [showAnonDetails, setShowAnonDetails] = useState(false);

  const handleAnonymize = async () => {
    setAnonBusy(true);
    try { await onAnonymize(); } finally { setAnonBusy(false); }
  };

  const handleDelete = async () => {
    setDeleteBusy(true);
    try { await onDelete(); } finally { setDeleteBusy(false); }
  };

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 px-3 py-2.5 space-y-2">
      {/* Header */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${row.isOriginal ? 'bg-primary/10 text-primary' : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-600 dark:text-neutral-300'}`}>
          {row.isOriginal ? 'original' : 'converted'}
        </span>
        <span className="text-sm font-medium text-neutral-900 dark:text-neutral-100 flex-1 truncate">{row.venueName}</span>
      </div>

      {/* Convert job status + details */}
      {cvt && (
        <JobStatusLine
          job={cvt}
          label="Conversion"
          showDetails={showCvtDetails}
          onToggleDetails={() => setShowCvtDetails((p) => !p)}
        />
      )}

      {/* Anonymize job status + details */}
      {anon && (
        <JobStatusLine
          job={anon}
          label="Anonymization"
          showDetails={showAnonDetails}
          onToggleDetails={() => setShowAnonDetails((p) => !p)}
        />
      )}

      {/* Downloads + anonymize + delete */}
      <div className="flex items-center gap-2 flex-wrap">
        {cvt?.output_url && (
          <a href={getConversionDownloadUrl(cvt.id)} download
            className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-700 px-2 py-1 text-[11px] hover:bg-neutral-100 dark:hover:bg-neutral-800">
            <Download size={10} /> Converted ZIP
          </a>
        )}
        {anon?.output_url && (
          <a href={getConversionDownloadUrl(anon.id)} download
            className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-700 px-2 py-1 text-[11px] hover:bg-neutral-100 dark:hover:bg-neutral-800">
            <Download size={10} /> Anonymized ZIP
          </a>
        )}
        <button
          type="button"
          title={!row.isOriginal && cvt?.status !== 'completed' ? 'Conversion must succeed before anonymizing' : undefined}
          disabled={anonBusy || anon?.status === 'running' || (!row.isOriginal && cvt?.status !== 'completed')}
          onClick={handleAnonymize}
          className="ml-auto inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-700 px-2 py-1 text-[11px] hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50"
        >
          {(anonBusy || anon?.status === 'running') ? (
            <><Loader2 size={10} className="animate-spin" /> Anonymizing…</>
          ) : anon ? (
            <><RefreshCw size={10} /> Re-anonymize</>
          ) : (
            'Anonymize'
          )}
        </button>
        {!row.isOriginal && (
          <button
            type="button"
            disabled={deleteBusy || cvt?.status === 'running' || anon?.status === 'running'}
            onClick={handleDelete}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800 px-2 py-1 text-[11px] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 disabled:opacity-50"
          >
            {deleteBusy ? <Loader2 size={10} className="animate-spin" /> : <Trash2 size={10} />}
          </button>
        )}
      </div>
    </div>
  );
}

function JobStatusLine({
  job, label, showDetails, onToggleDetails,
}: {
  job: ConversionJobOut;
  label: string;
  showDetails: boolean;
  onToggleDetails: () => void;
}) {
  const running = job.status === 'running';
  const failed = job.status === 'failed';
  const hasDetails = job.errors.length > 0 || job.warnings.length > 0;

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2 text-[11px]">
        {running && <Loader2 size={10} className="animate-spin text-primary" />}
        <span className={running ? 'text-primary' : failed ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}>
          {label}: {running ? 'running…' : failed ? 'failed' : job.similarity_score != null ? `done · ${(job.similarity_score * 100).toFixed(0)}% similar` : 'done'}
        </span>
        {hasDetails && (
          <button
            type="button"
            onClick={onToggleDetails}
            title={showDetails ? 'Hide details' : `${job.errors.length + job.warnings.length} error/warning${job.errors.length + job.warnings.length !== 1 ? 's' : ''}`}
            className={`ml-auto rounded p-0.5 transition-colors ${showDetails ? 'text-neutral-700 dark:text-neutral-200 bg-neutral-200 dark:bg-neutral-700' : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700'}`}
          >
            <Info size={11} />
          </button>
        )}
      </div>
      {showDetails && (
        <ul className="pl-3 border-l-2 border-neutral-200 dark:border-neutral-700 space-y-0.5 text-[11px]">
          {job.errors.map((e, i) => <li key={i} className="text-red-600 dark:text-red-300">{e}</li>)}
          {job.warnings.map((w, i) => <li key={i} className="text-amber-600 dark:text-amber-400">{w}</li>)}
        </ul>
      )}
    </div>
  );
}
