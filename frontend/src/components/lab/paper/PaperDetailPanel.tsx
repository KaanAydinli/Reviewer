'use client';

import { useEffect, useRef, useState } from 'react';
import { X, FileText, ListChecks, CheckSquare, Square } from 'lucide-react';
import { HostPaperView } from './HostPaperView';
import { ReviewerPaperView } from './ReviewerPaperView';
import { AuthorPaperView } from './AuthorPaperView';
import type { AuthorSubmissionRequestOut, ReviewerInfo, PaperOut, ReviewerRequestOut } from '@/lib/api';
import { getPaper } from '@/lib/api';
import { PaperStatusStepper } from '../../ui/PaperStatusStepper';

export type PaperStatusType = 'draft' | 'waiting' | 'reviewing' | 'review_done' | 'submitted' | 'accepted' | 'rejected';

export type PaperRole = 'host' | 'reviewer' | 'author';

export type PaperData = {
  id: string;
  title: string;
  status: PaperStatusType;
  overleafUrl: string;
  author_ids?: string[];
  authors: string[];
  reviewers: ReviewerInfo[];
  declined_reviewers?: ReviewerInfo[];
  requests?: ReviewerRequestOut[];
  author_submission_request?: AuthorSubmissionRequestOut;
  role: PaperRole;
  abstract?: string;
  members?: { name: string; user_id: string }[];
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

        <div className="px-10 pt-6 pb-2 bg-gradient-to-br from-neutral-50/50 to-white dark:from-neutral-900/50 dark:to-neutral-950 border-b border-neutral-200 dark:border-neutral-800">
          <PaperStatusStepper status={paper.status} />
        </div>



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
                  members={paper.members}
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
