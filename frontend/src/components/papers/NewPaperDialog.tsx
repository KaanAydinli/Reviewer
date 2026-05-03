'use client';

import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, FileText, Loader2 } from 'lucide-react';
import { createPaper, type Paper } from '@/lib/papers';
import { acceptOverleafInvite, getAnalysisPaperMainFileCandidates } from '@/lib/api';

type Step = 'details' | 'detecting' | 'pick-file' | 'creating';

const STAGES: { id: Step; label: string }[] = [
  { id: 'details',   label: 'Project URL' },
  { id: 'pick-file', label: 'Main File'   },
  { id: 'creating',  label: 'Create'      },
];

function StageBar({ step }: { step: Step }) {
  const order: Step[] = ['details', 'pick-file', 'creating'];
  const current = order.indexOf(step === 'detecting' ? 'pick-file' : step);

  return (
    <div className="flex items-center gap-1.5">
      {STAGES.map(({ id, label }, idx) => {
        const done   = idx < current;
        const active = idx === current;

        const pill = active
          ? 'border-primary/60 bg-primary/10 text-primary'
          : done
          ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
          : 'border-neutral-200 dark:border-neutral-800 text-neutral-400 dark:text-neutral-600';

        const badge = active
          ? 'bg-primary text-white'
          : done
          ? 'bg-emerald-500 text-white'
          : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-500';

        return (
          <span key={id} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${pill}`}>
            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${badge}`}>
              {done ? <Check size={8} strokeWidth={3} /> : <span>{idx + 1}</span>}
            </span>
            {label}
          </span>
        );
      })}
    </div>
  );
}

type Props = {
  open: boolean;
  labId: string;
  onClose: () => void;
  onCreated: (paper: Paper) => void;
  onFailed?: (message: string) => void;
};

export function NewPaperDialog({ open, labId, onClose, onCreated }: Props) {
  const [step, setStep] = useState<Step>('details');

  // Step 1 state
  const [url, setUrl]           = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  // Step 2 state
  const [candidates, setCandidates] = useState<string[]>([]);
  const [detectError, setDetectError] = useState<string | null>(null);

  // Step 3 state
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [createError, setCreateError]   = useState<string | null>(null);
  const [creating, setCreating]         = useState(false);

  if (!open) return null;

  const reset = () => {
    setStep('details');
    setUrl(''); setInviteUrl(''); setShowHelp(false); setDetailsError(null);
    setCandidates([]); setDetectError(null);
    setSelectedFile(null); setCreateError(null); setCreating(false);
  };

  const handleClose = () => { reset(); onClose(); };

  // ── Step 1 → 2: validate then clone ──────────────────────────────────────
  const handleContinue = async () => {
    setDetailsError(null);
    const trimUrl    = url.trim();
    const trimInvite = inviteUrl.trim();

    if (!trimUrl) { setDetailsError('Overleaf URL is required'); return; }
    if (!trimUrl.includes('overleaf.com/project/')) {
      setDetailsError('Must be a valid Overleaf project URL (overleaf.com/project/...)');
      return;
    }
    if (!trimInvite) { setDetailsError('Invite URL is required'); return; }
    if (!trimInvite.includes('overleaf.com')) {
      setDetailsError('Must be a valid Overleaf URL');
      return;
    }

    setStep('detecting');
    setDetectError(null);

    try {
      const files = await getAnalysisPaperMainFileCandidates(trimUrl, trimInvite);
      setCandidates(files);
      if (files.length === 1) setSelectedFile(files[0]);
      setStep('pick-file');
    } catch {
      setDetectError('Could not clone the project. Check that the invite URL is correct and the bot has been added as a collaborator.');
      setStep('pick-file'); // still show the step so they can see the error / go back
    }
  };

  // ── Step 3: create paper ──────────────────────────────────────────────────
  const handleCreate = async () => {
    setCreateError(null);
    setCreating(true);
    const trimUrl    = url.trim();
    const trimInvite = inviteUrl.trim();
    try {
      const [paper] = await Promise.all([
        createPaper(trimUrl, trimInvite, labId, selectedFile),
        acceptOverleafInvite(trimInvite).catch(() => null),
      ]);
      reset();
      onCreated(paper);
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : 'Failed to create paper');
    } finally {
      setCreating(false);
    }
  };

  const inputCls =
    'mt-1.5 w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';
  const labelCls =
    'mt-4 block text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 shadow-2xl">

        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">New paper</h2>
            <p className="mt-0.5 text-sm text-neutral-500 dark:text-neutral-400">
              {step === 'details'   && 'Paste your Overleaf project and invite URLs.'}
              {step === 'detecting' && 'Cloning project to detect LaTeX files…'}
              {step === 'pick-file' && (candidates.length > 1 ? 'Select the main .tex file for this paper.' : 'Confirm and create the paper.')}
              {step === 'creating'  && 'Creating paper…'}
            </p>
          </div>
          <button type="button" onClick={handleClose}
            className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            aria-label="Close">✕</button>
        </div>

        {/* Stage bar */}
        <StageBar step={step} />

        {/* ── Step 1: Details ────────────────────────────────────────────── */}
        {step === 'details' && (
          <div className="mt-5">
            <label className={labelCls.replace('mt-4', 'mt-0')}>Overleaf project URL</label>
            <input type="url" value={url} onChange={e => setUrl(e.target.value)}
              placeholder="https://www.overleaf.com/project/..."
              autoFocus className={inputCls} />

            <label className={labelCls}>Collaborator invite URL</label>
            <input type="url" value={inviteUrl} onChange={e => setInviteUrl(e.target.value)}
              placeholder="https://www.overleaf.com/project/.../invite/token/..."
              className={inputCls} />

            <button type="button" onClick={() => setShowHelp(v => !v)}
              className="mt-2 flex items-center gap-1 text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors">
              {showHelp ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              How do I get these URLs?
            </button>
            {showHelp && (
              <div className="mt-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 px-4 py-3 text-xs text-neutral-600 dark:text-neutral-400 space-y-2">
                <p><span className="font-semibold text-neutral-800 dark:text-neutral-200">Project URL</span> — copy from your browser while the project is open. Looks like <span className="font-mono">overleaf.com/project/&lt;id&gt;</span>.</p>
                <p><span className="font-semibold text-neutral-800 dark:text-neutral-200">Invite URL</span> — in Overleaf go to <span className="font-semibold">Share → Invite by link</span> and copy the link. The AI reviewer needs editor access.</p>
              </div>
            )}

            {detailsError && <p className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">{detailsError}</p>}

            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={handleClose}
                className="rounded-lg border border-neutral-200 dark:border-neutral-700 px-3 py-1.5 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800">
                Cancel
              </button>
              <button type="button" onClick={handleContinue}
                className="rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-white shadow-sm transition hover:opacity-90">
                Continue →
              </button>
            </div>
          </div>
        )}

        {/* ── Step 2: Detecting (loading) ────────────────────────────────── */}
        {step === 'detecting' && (
          <div className="mt-8 flex flex-col items-center gap-3 py-6">
            <Loader2 size={28} className="animate-spin text-primary" />
            <p className="text-sm text-neutral-500 dark:text-neutral-400">Cloning project and detecting .tex files…</p>
          </div>
        )}

        {/* ── Step 3: Pick file ──────────────────────────────────────────── */}
        {step === 'pick-file' && (
          <div className="mt-5">
            {detectError && (
              <div className="mb-4 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                {detectError} You can still create the paper — the main file can be set later.
              </div>
            )}

            {candidates.length > 1 && (
              <>
                <p className="mb-3 text-xs text-neutral-500 dark:text-neutral-400">
                  {candidates.length} .tex files found — pick the main one:
                </p>
                <div className="space-y-1.5 max-h-52 overflow-y-auto">
                  {candidates.map(f => (
                    <button key={f} type="button" onClick={() => setSelectedFile(f)}
                      className={`w-full flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition-all ${
                        selectedFile === f
                          ? 'border-primary/60 bg-primary/8 text-primary'
                          : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                      }`}>
                      <FileText size={13} className="shrink-0 opacity-60" />
                      <span className="font-mono truncate">{f}</span>
                      {selectedFile === f && <Check size={12} className="ml-auto shrink-0" />}
                    </button>
                  ))}
                </div>
              </>
            )}

            {candidates.length === 1 && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                <FileText size={13} className="shrink-0" />
                <span className="font-mono truncate">{candidates[0]}</span>
                <Check size={12} className="ml-auto shrink-0" />
              </div>
            )}

            {createError && <p className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">{createError}</p>}

            <div className="mt-6 flex justify-between gap-2">
              <button type="button" onClick={() => setStep('details')}
                className="rounded-lg border border-neutral-200 dark:border-neutral-700 px-3 py-1.5 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800">
                ← Back
              </button>
              <button type="button" onClick={handleCreate} disabled={creating || (candidates.length > 1 && !selectedFile)}
                className="rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-white shadow-sm transition hover:opacity-90 disabled:opacity-50">
                {creating ? <><Loader2 size={13} className="inline animate-spin mr-1.5" />Creating…</> : 'Create paper'}
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
