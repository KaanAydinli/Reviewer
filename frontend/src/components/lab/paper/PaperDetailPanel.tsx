'use client';

import { useEffect, useRef, useState } from 'react';
import { X, FileText, ListChecks, CheckSquare, Square, GitBranch } from 'lucide-react';
import { HostPaperView } from './HostPaperView';
import { ReviewerPaperView } from './ReviewerPaperView';
import { AuthorPaperView } from './AuthorPaperView';
import type { AuthorSubmissionRequestOut, ReviewerInfo, PaperOut, ReviewerRequestOut, PaperPipelineState } from '@/lib/api';
import { createVenueBranch, switchPipelineBranch, renamePipelineBranch, closePipelineBranch, updatePaperPipeline, markPipelineStep, getPaper } from '@/lib/api';

export type PaperStatusType = 'draft' | 'waiting' | 'reviewing' | 'review_done' | 'published';

export type PaperRole = 'host' | 'reviewer' | 'author';

export type PaperData = {
  id: string;
  title: string;
  status: 'draft' | 'waiting' | 'reviewing' | 'review_done' | 'published';
  overleafUrl: string;
  author_ids?: string[];
  authors: string[];
  reviewers: ReviewerInfo[];
  declined_reviewers?: ReviewerInfo[];
  requests?: ReviewerRequestOut[];
  author_submission_request?: AuthorSubmissionRequestOut;
  role: PaperRole;
  abstract?: string;
  pipeline?: PaperPipelineState;
};

type PaperDetailPanelProps = {
  paper: PaperData | null;
  onClose: () => void;
  onPaperUpdated?: (updated: PaperOut) => void;
};

const checklistItems = [
  'Abstract clearly summarizes the paper',
  'Research question is well-defined',
  'Methodology is sound and reproducible',
  'Literature review is comprehensive',
  'Results are clearly presented',
  'Discussion addresses limitations',
  'Conclusions align with findings',
  'References are complete and formatted',
  'Figures and tables are clear',
  'Writing quality is adequate',
];

function ChecklistPanel({ onClose }: { onClose: () => void }) {
  const [checks, setChecks] = useState<boolean[]>(Array(checklistItems.length).fill(false));
  const toggle = (i: number) => setChecks((prev) => prev.map((v, idx) => (idx === i ? !v : v)));
  const count = checks.filter(Boolean).length;

  return (
    <div className="w-72 flex-shrink-0 border-l border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex-shrink-0">
        <div className="flex items-center gap-2">
          <ListChecks size={15} className="text-violet-500" />
          <span className="text-sm font-semibold text-neutral-900 dark:text-white">Checklist</span>
          <span className="text-xs text-neutral-400 tabular-nums">
            {count}/{checklistItems.length}
          </span>
        </div>
        <button
          onClick={onClose}
          className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 transition"
        >
          <X size={14} />
        </button>
      </div>

      {/* Progress */}
      <div className="px-4 py-2 border-b border-neutral-100 dark:border-neutral-800">
        <div className="w-full h-1.5 bg-neutral-200 dark:bg-neutral-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-violet-500 to-purple-500 rounded-full transition-all duration-300"
            style={{ width: `${(count / checklistItems.length) * 100}%` }}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3">
        <div className="flex flex-col gap-1">
          {checklistItems.map((item, i) => (
            <button
              key={i}
              onClick={() => toggle(i)}
              className="flex items-start gap-3 text-left py-2 group w-full"
            >
              <div
                className={`mt-0.5 flex-shrink-0 transition-colors ${checks[i] ? 'text-violet-500' : 'text-neutral-300 dark:text-neutral-600 group-hover:text-neutral-400'}`}
              >
                {checks[i] ? <CheckSquare size={15} /> : <Square size={15} />}
              </div>
              <span
                className={`text-xs leading-relaxed transition-colors ${checks[i] ? 'text-neutral-400 dark:text-neutral-500 line-through' : 'text-neutral-700 dark:text-neutral-300 group-hover:text-neutral-900 dark:group-hover:text-white'}`}
              >
                {item}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PaperDetailPanel({ paper, onClose, onPaperUpdated }: PaperDetailPanelProps) {
  const [showChecklist, setShowChecklist] = useState(false);
  const [branchBusy, setBranchBusy] = useState(false);
  const [branchError, setBranchError] = useState<string | null>(null);
  const [draggedStepId, setDraggedStepId] = useState<string | null>(null);
  const submitPromptKeyRef = useRef<string | null>(null);
  const onPaperUpdatedRef = useRef(onPaperUpdated);

  useEffect(() => {
    onPaperUpdatedRef.current = onPaperUpdated;
  }, [onPaperUpdated]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  useEffect(() => {
    if (paper) {
      document.body.style.overflow = 'hidden';
      setShowChecklist(false);
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [paper]);

  useEffect(() => {
    if (!paper?.id) return;
    let cancelled = false;

    getPaper(paper.id)
      .then((updated) => {
        if (!cancelled) onPaperUpdatedRef.current?.(updated);
      })
      .catch(() => {
        // Keep existing paper snapshot if refresh fails.
      });

    return () => {
      cancelled = true;
    };
  }, [paper?.id]);

  const canManageBranches = paper?.role === 'host' || paper?.role === 'author';
  const pipelineBranches = paper?.pipeline?.branches ?? [];
  const activeBranch = pipelineBranches.find((b) => b.id === paper?.pipeline?.active_branch_id);
  const activeSteps = activeBranch?.steps.filter((s) => s.enabled) ?? [];
  const activeStepIndex = activeSteps.findIndex((s) => s.id === activeBranch?.current_step_id);

  const displayPipelineStepLabel = (stepId: string, fallback: string) => {
    if (stepId === 'reference_format_check' || stepId === 'ai_review' || stepId === 'reviewing') {
      return 'In Review';
    }
    return fallback;
  };

  const moveToPaperSubmitted = async () => {
    if (!paper?.pipeline || !activeBranch) return;
    setBranchBusy(true);
    setBranchError(null);
    try {
      const updated = await markPipelineStep(paper.id, {
        branch_id: activeBranch.id,
        step_id: 'review_done',
        action: 'complete',
      });
      onPaperUpdated?.(updated);
    } catch (err) {
      setBranchError(err instanceof Error ? err.message : 'Failed to move to paper submitted');
    } finally {
      setBranchBusy(false);
    }
  };

  useEffect(() => {
    const shouldPrompt =
      paper?.role === 'host' &&
      !!paper?.pipeline &&
      !!activeBranch &&
      activeBranch.current_step_id === 'review_done' &&
      !branchBusy;

    if (!shouldPrompt) {
      return;
    }

    if (!paper || !activeBranch) {
      return;
    }

    const promptKey = `${paper.id}:${activeBranch.id}:${activeBranch.current_step_id}`;
    if (submitPromptKeyRef.current === promptKey) {
      return;
    }
    submitPromptKeyRef.current = promptKey;

    const confirmed = window.confirm(
      'Review tamamlandi. Simdi paperi submit edelim mi? Onaylarsan sonraki adim Paper Submitted olacak.'
    );

    if (!confirmed) {
      return;
    }

    void moveToPaperSubmitted();
  }, [paper, activeBranch, canManageBranches, branchBusy, moveToPaperSubmitted]);

  const moveStepToTarget = async (fromStepId: string, toStepId: string) => {
    if (!paper || !paper.pipeline || !activeBranch || !canManageBranches) return;
    if (fromStepId === toStepId) return;

    const steps = activeBranch.steps;
    const fromIdx = steps.findIndex((s) => s.id === fromStepId);
    const toIdx = steps.findIndex((s) => s.id === toStepId);
    if (fromIdx < 0 || toIdx < 0) return;

    const moving = steps[fromIdx];
    if (!moving.allow_reorder) return;

    const order = [...steps.map((s) => s.id)];
    const [item] = order.splice(fromIdx, 1);
    order.splice(toIdx, 0, item);

    setBranchBusy(true);
    setBranchError(null);
    try {
      await updatePaperPipeline(paper.id, order, activeBranch.id);
      const updated = await switchPipelineBranch(paper.id, activeBranch.id);
      onPaperUpdated?.(updated);
    } catch (err) {
      setBranchError(err instanceof Error ? err.message : 'Failed to reorder step');
    } finally {
      setBranchBusy(false);
      setDraggedStepId(null);
    }
  };

  const createBranch = async () => {
    if (!paper || !canManageBranches) return;
    const venue = window.prompt('Venue name (e.g. IEEE, ACM, NeurIPS):', 'IEEE');
    if (!venue || !venue.trim()) return;
    const suggested = `${venue.trim()} branch`;
    const branchName = window.prompt('Branch name (auto suggested, editable):', suggested) ?? suggested;
    const deadline = window.prompt('Deadline (YYYY-MM-DD, optional):', '') || undefined;

    setBranchBusy(true);
    setBranchError(null);
    try {
      const updated = await createVenueBranch(paper.id, {
        venue: venue.trim(),
        branch_name: branchName.trim(),
        deadline_date: deadline,
      });
      onPaperUpdated?.(updated);
    } catch (err) {
      setBranchError(err instanceof Error ? err.message : 'Failed to create venue branch');
    } finally {
      setBranchBusy(false);
    }
  };

  const renameBranch = async (branchId: string, currentName: string) => {
    if (!paper || !canManageBranches) return;
    const nextName = window.prompt('New branch name:', currentName);
    if (!nextName || !nextName.trim()) return;
    setBranchBusy(true);
    setBranchError(null);
    try {
      const updated = await renamePipelineBranch(paper.id, branchId, nextName.trim());
      onPaperUpdated?.(updated);
    } catch (err) {
      setBranchError(err instanceof Error ? err.message : 'Failed to rename branch');
    } finally {
      setBranchBusy(false);
    }
  };

  const closeBranch = async (branchId: string, branchName: string) => {
    if (!paper || !canManageBranches) return;
    const ok = window.confirm(`Close branch '${branchName}'? This action requires confirmation.`);
    if (!ok) return;
    setBranchBusy(true);
    setBranchError(null);
    try {
      const updated = await closePipelineBranch(paper.id, branchId);
      onPaperUpdated?.(updated);
    } catch (err) {
      setBranchError(err instanceof Error ? err.message : 'Failed to close branch');
    } finally {
      setBranchBusy(false);
    }
  };

  const switchBranch = async (branchId: string) => {
    if (!paper) return;
    setBranchBusy(true);
    setBranchError(null);
    try {
      const updated = await switchPipelineBranch(paper.id, branchId);
      onPaperUpdated?.(updated);
    } catch (err) {
      setBranchError(err instanceof Error ? err.message : 'Failed to switch branch');
    } finally {
      setBranchBusy(false);
    }
  };

  if (!paper) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      {/* Centered modal — 85vw, 70vh */}
      <div className="relative z-10 w-auto h-[78vh] bg-white dark:bg-neutral-950 rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-violet-500 flex items-center justify-center flex-shrink-0">
              <FileText size={13} className="text-white" />
            </div>
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
              {paper.title}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="ml-3 flex-shrink-0 w-7 h-7 rounded-lg bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 flex items-center justify-center text-neutral-500 dark:text-neutral-400 transition"
          >
            <X size={14} />
          </button>
        </div>

        {paper.pipeline && (
          <div className="px-5 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-gradient-to-r from-neutral-50 to-white dark:from-neutral-900 dark:to-neutral-950">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400 font-semibold">
                <GitBranch size={12} />
                Submission Pipeline
              </div>
              {canManageBranches && (
                <button
                  onClick={createBranch}
                  disabled={branchBusy}
                  className="text-[10px] px-2.5 py-1 rounded-md bg-blue-600 text-white disabled:opacity-50 hover:bg-blue-700 transition"
                >
                  + Venue Change
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 mb-3">
              {pipelineBranches.map((branch) => {
                const isActive = branch.id === paper.pipeline?.active_branch_id;
                return (
                  <div
                    key={branch.id}
                    className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 whitespace-nowrap ${
                      isActive
                        ? 'border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-900/25'
                        : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950'
                    }`}
                  >
                    <button
                      onClick={() => switchBranch(branch.id)}
                      disabled={branchBusy}
                      className="text-left"
                    >
                      <div className="text-[11px] font-semibold text-neutral-800 dark:text-neutral-200">
                        {branch.name} {branch.closed ? '(closed)' : ''}
                      </div>
                      <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                        {branch.venue}{branch.deadline_date ? ` • ${branch.deadline_date}` : ''}
                      </div>
                    </button>
                    {canManageBranches && !branch.closed && (
                      <>
                        <button
                          onClick={() => renameBranch(branch.id, branch.name)}
                          disabled={branchBusy}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-700"
                        >
                          Rename
                        </button>
                        <button
                          onClick={() => closeBranch(branch.id, branch.name)}
                          disabled={branchBusy}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
                        >
                          Close
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {activeBranch && (
              <div className="overflow-x-auto pb-1">
                <div className="flex items-center min-w-max gap-0">
                  {activeSteps.map((step, idx) => {
                    const isCurrent = idx === activeStepIndex;
                    const isDone = idx < activeStepIndex || activeBranch.completed_step_ids.includes(step.id);
                    const canDrag = canManageBranches && step.allow_reorder && !branchBusy && !activeBranch.closed;
                    return (
                      <div key={step.id} className="flex items-center">
                        <div
                          draggable={canDrag}
                          onDragStart={() => setDraggedStepId(step.id)}
                          onDragOver={(e) => {
                            if (!canManageBranches || !draggedStepId) return;
                            e.preventDefault();
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (!draggedStepId) return;
                            void moveStepToTarget(draggedStepId, step.id);
                          }}
                          className={`rounded-full px-3 py-1.5 text-[11px] border font-semibold transition ${
                            isCurrent
                              ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-900 dark:border-white'
                              : isDone
                                ? 'bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-900/35 dark:text-emerald-300 dark:border-emerald-700'
                                : 'bg-white text-neutral-500 border-neutral-300 dark:bg-neutral-900 dark:text-neutral-400 dark:border-neutral-700'
                          } ${canDrag ? 'cursor-move' : ''} ${draggedStepId === step.id ? 'opacity-60' : ''}`}
                        >
                          {displayPipelineStepLabel(step.id, step.label)}
                        </div>
                        {idx < activeSteps.length - 1 && (
                          <div
                            className={`h-[2px] w-10 mx-1 ${
                              idx < activeStepIndex
                                ? 'bg-emerald-400 dark:bg-emerald-500'
                                : 'bg-neutral-300 dark:bg-neutral-700'
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {branchError && <p className="mt-2 text-[10px] text-red-500">{branchError}</p>}
            {paper.pipeline.pending_confirmation_message && (
              <p className="mt-2 text-[10px] text-amber-600 dark:text-amber-400">
                {paper.pipeline.pending_confirmation_message}
              </p>
            )}
            {paper.role === 'host' && activeBranch?.current_step_id === 'review_done' && (
              <button
                onClick={() => void moveToPaperSubmitted()}
                disabled={branchBusy}
                className="mt-2 text-[11px] px-3 py-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition"
              >
                Submit Now (Paper Submitted)
              </button>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left — Paper Preview */}
          <div className="w-[500px] bg-neutral-50 dark:bg-neutral-900 overflow-hidden flex flex-col p-6">
            <div className="w-full bg-white dark:bg-neutral-950 shadow-sm rounded-2xl p-8 border border-neutral-200 dark:border-neutral-800 flex-1 overflow-hidden">
              <div className="text-center mb-6">
                <h1 className="text-base font-bold text-neutral-900 dark:text-white leading-snug">
                  {paper.title}
                </h1>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  Academic Research Paper
                </p>
              </div>

              <div className="mb-5">
                <h2 className="text-xs font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wide mb-1.5">
                  Abstract
                </h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {paper.abstract ??
                    'This paper presents a comprehensive study exploring the fundamental aspects of the research domain. The methodology involves rigorous analysis and systematic evaluation of existing approaches. Our results demonstrate significant improvements over baseline methods.'}
                </p>
              </div>

              <div className="space-y-4">
                {[
                  '1. Introduction',
                  '2. Related Work',
                  '3. Methodology',
                  '4. Experiments',
                  '5. Results & Discussion',
                  '6. Conclusion',
                  '7. References',
                ].map((section) => (
                  <div key={section}>
                    <h2 className="text-xs font-bold text-neutral-600 dark:text-neutral-300 mb-1.5">
                      {section}
                    </h2>
                    <div className="space-y-1.5">
                      <div className="h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full w-full" />
                      <div className="h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full w-11/12" />
                      <div className="h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full w-5/6" />
                      <div className="h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full w-4/5" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right — Role Panel */}
          <div className="w-80 flex-shrink-0 border-l border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-y-auto">
            <div className="p-5">
              {paper.role === 'host' && (
                <>
                <HostPaperView
                  paperId={paper.id}
                  overleafUrl={paper.overleafUrl}
                  status={paper.status}
                  reviewers={paper.reviewers}
                  authors={paper.authors}
                  declinedReviewers={paper.declined_reviewers}
                  requests={paper.requests}
                  authorSubmissionRequest={paper.author_submission_request}
                  onPaperUpdated={onPaperUpdated}
                />
                </>
              )}
              {paper.role === 'reviewer' && (
                <>
                <ReviewerPaperView
                  paperId={paper.id}
                  overleafUrl={paper.overleafUrl}
                  status={paper.status}
                  reviewers={paper.reviewers}
                  requests={paper.requests}
                  onPaperUpdated={onPaperUpdated}
                  onOpenChecklist={() => setShowChecklist((v) => !v)}
                  checklistOpen={showChecklist}
                />
                </>
              )}
              {paper.role === 'author' && (
                <>
                <AuthorPaperView
                  paperId={paper.id}
                  overleafUrl={paper.overleafUrl}
                  status={paper.status}
                  currentStepId={paper.pipeline?.current_step_id}
                  reviewers={
                    paper.reviewers as ((typeof paper.reviewers)[0] & { reviewComplete: boolean })[]
                  }
                  authorSubmissionRequest={paper.author_submission_request}
                  onPaperUpdated={onPaperUpdated}
                />
                </>
              )}
            </div>
          </div>

          {/* Checklist slide-in panel (reviewer only) */}
          <div
            className={`overflow-hidden transition-all duration-300 ease-in-out ${showChecklist ? 'w-72' : 'w-0'}`}
          >
            {showChecklist && <ChecklistPanel onClose={() => setShowChecklist(false)} />}
          </div>
        </div>
      </div>
    </div>
  );
}
