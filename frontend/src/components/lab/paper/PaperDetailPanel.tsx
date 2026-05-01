'use client';

import { useEffect, useState } from 'react';
import { X, FileText, ListChecks, CheckSquare, Square, FileSearch, BookCheck, Building2, Database, Loader2, ChevronDown, ChevronRight, Wand2, FolderInput, Download, GitBranch } from 'lucide-react';
import { HostPaperView } from './HostPaperView';
import { ReviewerPaperView } from './ReviewerPaperView';
import { AuthorPaperView } from './AuthorPaperView';
import { VenueSelector } from '@/components/venues/VenueSelector';
import { anonymizeAnalysisPaper, convertAnalysisPaper, createAnalysisPaper, getAnalysisPaperMainFileCandidates, getAnalysisPaperProjectTexFiles, getAnalysisRun, getConversionDownloadUrl, listAnalysisPapers, listAnalysisRuns, listVenues, postFormatComments, postReferenceComments, runFormatCheck, runReferenceCheck, updateAnalysisPaper } from '@/lib/api';
import type {
  AnalysisPaperOut,
  AnalysisRunOut,
  AuthorSubmissionRequestOut,
  FormatReportOut,
  PaperOut,
  PostedCommentsOut,
  ReferenceReportOut,
  ReviewerInfo,
  ReviewerRequestOut,
  ReviewDoneChecklist,
  VenueOut,
} from '@/lib/api';

export type PaperStatusType =
  | 'reviewer_assignment'
  | 'venue_decision'
  | 'in_review'
  | 'review_done'
  | 'accepted'
  | 'rejected'
  | 'change_required';

export type PaperRole = 'host' | 'reviewer' | 'author';

export type PaperData = {
  id: string;
  title: string;
  status: PaperStatusType;
  overleafUrl: string;
  overleafInviteUrl?: string;
  venue_id?: number | null;
  author_ids?: string[];
  authors: string[];
  reviewers: ReviewerInfo[];
  declined_reviewers?: ReviewerInfo[];
  requests?: ReviewerRequestOut[];
  author_submission_request?: AuthorSubmissionRequestOut;
  role: PaperRole;
  abstract?: string;
  members?: { name: string; user_id: string; email?: string }[];
  response_deadline?: string;
  round?: number;
  past_round_reviewers?: import('@/lib/api').PastRoundInfo[];
  currentUserId?: string;
  deadline_date?: string;
  paperTitle?: string;
  review_done_checklist?: ReviewDoneChecklist;
};

type PaperDetailPanelProps = {
  paper: PaperData | null;
  onClose: () => void;
  onPaperUpdated?: (updated: PaperOut) => void;
  labId?: string;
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

function ChecklistPanel({ paperId, onClose }: { paperId: string; onClose: () => void }) {
  const storageKey = `reviewer-checklist:${paperId}`;
  const [checks, setChecks] = useState<boolean[]>(() => {
    if (typeof window === 'undefined') return Array(checklistItems.length).fill(false);
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return Array(checklistItems.length).fill(false);
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length === checklistItems.length) {
        return parsed.map(Boolean);
      }
    } catch {
      // fall through to default
    }
    return Array(checklistItems.length).fill(false);
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(checks));
    } catch {
      // ignore quota / privacy-mode errors
    }
  }, [checks, storageKey]);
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

export function PaperDetailPanel({ paper, onClose, onPaperUpdated, labId }: PaperDetailPanelProps) {
  const [showChecklist, setShowChecklist] = useState(false);
  const [showVenueSelector, setShowVenueSelector] = useState(false);
  const [setupView, setSetupView] = useState<'analysis' | 'conversion'>('analysis');
  const [selectedVenueId, setSelectedVenueId] = useState<number | null>(paper?.venue_id ?? null);
  const [availableVenues, setAvailableVenues] = useState<VenueOut[]>([]);
  const [analysisPaper, setAnalysisPaper] = useState<AnalysisPaperOut | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [creatingAnalysisPaper, setCreatingAnalysisPaper] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisOverleafUrl, setAnalysisOverleafUrl] = useState(paper?.overleafUrl ?? '');
  const [analysisOverleafInviteUrl, setAnalysisOverleafInviteUrl] = useState(paper?.overleafInviteUrl ?? '');
  const [mainTexCandidates, setMainTexCandidates] = useState<string[]>([]);
  const [selectedMainTexPath, setSelectedMainTexPath] = useState('');
  const [detectingMainTex, setDetectingMainTex] = useState(false);
  const [referenceRun, setReferenceRun] = useState<AnalysisRunOut | null>(null);
  const [referenceLoading, setReferenceLoading] = useState(false);
  const [referenceError, setReferenceError] = useState<string | null>(null);
  const [showReferenceDetails, setShowReferenceDetails] = useState(false);
  const [postingComments, setPostingComments] = useState(false);
  const [postedCommentsResult, setPostedCommentsResult] = useState<PostedCommentsOut | null>(null);
  const [formatRun, setFormatRun] = useState<AnalysisRunOut | null>(null);
  const [formatLoading, setFormatLoading] = useState(false);
  const [formatError, setFormatError] = useState<string | null>(null);
  const [showFormatDetails, setShowFormatDetails] = useState(false);
  const [postingFormatComments, setPostingFormatComments] = useState(false);
  const [postedFormatCommentsResult, setPostedFormatCommentsResult] = useState<PostedCommentsOut | null>(null);
  const [conversionSubMode, setConversionSubMode] = useState<'convert' | 'anonymize'>('convert');
  const [targetConversionVenueId, setTargetConversionVenueId] = useState<number | null>(null);
  const [conversionOutputMode, setConversionOutputMode] = useState<'download_bundle' | 'in_place' | 'new_project'>('download_bundle');
  const [conversionBaseName, setConversionBaseName] = useState('');
  const [existingProjectTexFiles, setExistingProjectTexFiles] = useState<string[]>([]);
  const [loadingProjectTexFiles, setLoadingProjectTexFiles] = useState(false);
  const [conversionLoading, setConversionLoading] = useState(false);
  const [conversionJob, setConversionJob] = useState<import('@/lib/api').ConversionJobOut | null>(null);
  const [conversionMessage, setConversionMessage] = useState<string | null>(null);
  const [conversionError, setConversionError] = useState<string | null>(null);
  const [anonymizeOutputMode, setAnonymizeOutputMode] = useState<'download_bundle' | 'in_place' | 'new_project'>('download_bundle');
  const [anonymizeBaseName, setAnonymizeBaseName] = useState('');
  const [anonymizeLoading, setAnonymizeLoading] = useState(false);
  const [anonymizeJob, setAnonymizeJob] = useState<import('@/lib/api').ConversionJobOut | null>(null);
  const [anonymizeMessage, setAnonymizeMessage] = useState<string | null>(null);
  const [anonymizeError, setAnonymizeError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedVenueId(paper?.venue_id ?? null);
  }, [paper?.venue_id]);

  useEffect(() => {
    if (!labId) {
      setAvailableVenues([]);
      return;
    }

    let cancelled = false;
    listVenues(labId)
      .then((venues) => {
        if (!cancelled) setAvailableVenues(venues);
      })
      .catch(() => {
        if (!cancelled) setAvailableVenues([]);
      });

    return () => {
      cancelled = true;
    };
  }, [labId]);

  useEffect(() => {
    setAnalysisOverleafUrl(paper?.overleafUrl ?? '');
    setAnalysisOverleafInviteUrl(paper?.overleafInviteUrl ?? '');
    setMainTexCandidates([]);
    setSelectedMainTexPath('');
    setAnalysisError(null);
    setReferenceRun(null);
    setReferenceError(null);
    setShowReferenceDetails(false);
    setPostedCommentsResult(null);
    setFormatRun(null);
    setFormatError(null);
    setShowFormatDetails(false);
    setPostedFormatCommentsResult(null);
    setSetupView('analysis');
    setConversionSubMode('convert');
    setTargetConversionVenueId(null);
    setConversionOutputMode('download_bundle');
    setConversionBaseName('');
    setExistingProjectTexFiles([]);
    setLoadingProjectTexFiles(false);
    setConversionLoading(false);
    setConversionJob(null);
    setConversionMessage(null);
    setConversionError(null);
    setAnonymizeOutputMode('download_bundle');
    setAnonymizeBaseName('');
    setAnonymizeLoading(false);
    setAnonymizeJob(null);
    setAnonymizeMessage(null);
    setAnonymizeError(null);
  }, [paper?.id, paper?.overleafUrl, paper?.overleafInviteUrl]);

  useEffect(() => {
    setSelectedMainTexPath(analysisPaper?.main_tex_path ?? '');
  }, [analysisPaper?.id, analysisPaper?.main_tex_path]);

  useEffect(() => {
    if (setupView !== 'conversion' || !analysisPaper) {
      setExistingProjectTexFiles([]);
      return;
    }

    let cancelled = false;
    setLoadingProjectTexFiles(true);
    getAnalysisPaperProjectTexFiles(analysisPaper.id)
      .then((paths) => {
        if (!cancelled) setExistingProjectTexFiles(paths);
      })
      .catch(() => {
        if (!cancelled) setExistingProjectTexFiles([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingProjectTexFiles(false);
      });

    return () => {
      cancelled = true;
    };
  }, [setupView, analysisPaper?.id]);

  useEffect(() => {
    if (!paper || !labId || !selectedVenueId) {
      setAnalysisPaper(null);
      return;
    }

    let cancelled = false;
    setAnalysisLoading(true);
    setAnalysisError(null);

    listAnalysisPapers(labId, selectedVenueId)
      .then((papers) => {
        if (cancelled) return;
        const matched =
          papers.find((candidate) => candidate.overleaf_url === analysisOverleafUrl) ??
          papers.find((candidate) => candidate.title === paper.title);
        setAnalysisPaper(matched ?? null);
      })
      .catch((err) => {
        if (cancelled) return;
        setAnalysisError(err instanceof Error ? err.message : 'Failed to load analysis paper state');
      })
      .finally(() => {
        if (!cancelled) setAnalysisLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [paper, labId, selectedVenueId, analysisOverleafUrl]);

  useEffect(() => {
    if (!analysisPaper) {
      setReferenceRun(null);
      setFormatRun(null);
      return;
    }

    let cancelled = false;

    listAnalysisRuns(analysisPaper.id)
      .then(async (runs) => {
        if (cancelled) return;

        const latestReference = runs.find(
          (run) => run.check_type === 'reference' || run.check_type === 'both',
        );
        const latestFormat = runs.find(
          (run) => run.check_type === 'format' || run.check_type === 'both',
        );

        const uniqueRunIds = Array.from(
          new Set([latestReference?.id, latestFormat?.id].filter((value): value is number => typeof value === 'number')),
        );

        const loadedRuns = await Promise.all(uniqueRunIds.map((runId) => getAnalysisRun(runId)));
        if (cancelled) return;

        const runById = new Map(loadedRuns.map((run) => [run.id, run]));
        setReferenceRun(latestReference ? (runById.get(latestReference.id) ?? null) : null);
        setFormatRun(latestFormat ? (runById.get(latestFormat.id) ?? null) : null);
      })
      .catch(() => {
        if (cancelled) return;
      });

    return () => {
      cancelled = true;
    };
  }, [analysisPaper?.id]);

  if (!paper) return null;

  const handleSaveAnalysisPaper = async () => {
    if (!labId || !selectedVenueId || !analysisOverleafUrl.trim() || !analysisOverleafInviteUrl.trim()) {
      setAnalysisError('Venue, Overleaf URL, and Overleaf invite URL are required before saving the analysis paper.');
      return;
    }

    setCreatingAnalysisPaper(true);
    setAnalysisError(null);
    try {
      const trimmedOverleafUrl = analysisOverleafUrl.trim();
      const trimmedInviteUrl = analysisOverleafInviteUrl.trim();
      let resolvedMainTexPath = selectedMainTexPath.trim() || undefined;

      if (!resolvedMainTexPath) {
        const detectedCandidates = await getAnalysisPaperMainFileCandidates(trimmedOverleafUrl, trimmedInviteUrl);
        setMainTexCandidates(detectedCandidates);

        if (detectedCandidates.length > 1) {
          setAnalysisError('Multiple main .tex candidates found. Pick one below before creating the analysis paper.');
          return;
        }

        if (detectedCandidates.length === 1) {
          resolvedMainTexPath = detectedCandidates[0];
          setSelectedMainTexPath(detectedCandidates[0]);
        }
      }

      const saved = analysisPaper
        ? await updateAnalysisPaper(analysisPaper.id, {
            title: paper.title,
            venue_id: selectedVenueId,
            overleaf_url: trimmedOverleafUrl,
            overleaf_invite_url: trimmedInviteUrl,
            main_tex_path: resolvedMainTexPath,
          })
        : await createAnalysisPaper({
            title: paper.title,
            lab_id: labId,
            venue_id: selectedVenueId,
            overleaf_url: trimmedOverleafUrl,
            overleaf_invite_url: trimmedInviteUrl,
            main_tex_path: resolvedMainTexPath,
          });
      setAnalysisPaper(saved);
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : `Failed to ${analysisPaper ? 'update' : 'create'} analysis paper`);
    } finally {
      setCreatingAnalysisPaper(false);
    }
  };

  const handleReferenceCheck = async () => {
    if (!analysisPaper || !selectedVenueId) {
      setReferenceError('Create the analysis paper first.');
      return;
    }

    setReferenceLoading(true);
    setReferenceError(null);
    setPostedCommentsResult(null);
    try {
      const run = await runReferenceCheck(analysisPaper.id, selectedVenueId);
      setReferenceRun(run);
      setShowReferenceDetails(true);

      if ((run.reference_report?.violations?.length ?? 0) > 0) {
        setPostingComments(true);
        try {
          const result = await postReferenceComments(run.id);
          setPostedCommentsResult(result);
        } catch (err) {
          setReferenceError(err instanceof Error ? err.message : 'Reference check completed, but posting comments failed');
        } finally {
          setPostingComments(false);
        }
      }
    } catch (err) {
      setReferenceError(err instanceof Error ? err.message : 'Failed to run reference check');
    } finally {
      setReferenceLoading(false);
    }
  };

  const referenceReport: ReferenceReportOut | null = referenceRun?.reference_report ?? null;

  const handleFormatCheck = async () => {
    if (!analysisPaper || !selectedVenueId) {
      setFormatError('Create the analysis paper first.');
      return;
    }

    setFormatLoading(true);
    setFormatError(null);
    setPostedFormatCommentsResult(null);
    try {
      const run = await runFormatCheck(analysisPaper.id, selectedVenueId);
      setFormatRun(run);
      setShowFormatDetails(true);

      if ((run.format_report?.violations?.length ?? 0) > 0) {
        setPostingFormatComments(true);
        try {
          const result = await postFormatComments(run.id);
          setPostedFormatCommentsResult(result);
        } catch (err) {
          setFormatError(err instanceof Error ? err.message : 'Format check completed, but posting comments failed');
        } finally {
          setPostingFormatComments(false);
        }
      }
    } catch (err) {
      setFormatError(err instanceof Error ? err.message : 'Failed to run format check');
    } finally {
      setFormatLoading(false);
    }
  };

  const formatReport: FormatReportOut | null = formatRun?.format_report ?? null;
  const currentVenue = availableVenues.find((venue) => venue.id === selectedVenueId) ?? null;
  const targetConversionVenue = availableVenues.find((venue) => venue.id === targetConversionVenueId) ?? null;
  const normalizedConversionBaseName = conversionBaseName.trim().replace(/\.tex$/i, '');
  const derivedConversionTexPath = normalizedConversionBaseName ? `${normalizedConversionBaseName}.tex` : '';
  const conversionPathConflicts = derivedConversionTexPath
    ? existingProjectTexFiles.includes(derivedConversionTexPath)
    : false;
  const conversionBaseNameValid = normalizedConversionBaseName
    ? /^[A-Za-z0-9._-]+$/.test(normalizedConversionBaseName)
    : false;
  const conversionStageLabel = conversionJob?.stage
    ? ({
        loading_target_template: 'Loading target template',
        loading_source_paper: 'Loading source paper',
        rewriting_and_validating: 'Rewriting and validating',
        building_output: 'Building output',
        completed: 'Completed',
      } as const)[conversionJob.stage as 'loading_target_template' | 'loading_source_paper' | 'rewriting_and_validating' | 'building_output' | 'completed'] ?? conversionJob.stage
    : null;
  const conversionDestinationText = derivedConversionTexPath
    ? conversionOutputMode === 'download_bundle'
      ? `Will be added to the target template bundle as: ${derivedConversionTexPath}`
      : conversionOutputMode === 'in_place'
        ? `Will be added to the current paper project as: ${derivedConversionTexPath}`
        : `Will be added to the new project as: ${derivedConversionTexPath}`
    : null;

  const normalizedAnonymizeBaseName = anonymizeBaseName.trim().replace(/\.tex$/i, '');
  const derivedAnonymizeTexPath = normalizedAnonymizeBaseName ? `${normalizedAnonymizeBaseName}.tex` : '';
  const anonymizeBaseNameValid = normalizedAnonymizeBaseName
    ? /^[A-Za-z0-9._-]+$/.test(normalizedAnonymizeBaseName)
    : false;
  const anonymizeStageLabel = anonymizeJob?.stage
    ? ({
        loading_source_paper: 'Loading source paper',
        rewriting_and_validating: 'Rewriting and validating',
        building_output: 'Building output',
        completed: 'Completed',
      } as const)[anonymizeJob.stage as 'loading_source_paper' | 'rewriting_and_validating' | 'building_output' | 'completed'] ?? anonymizeJob.stage
    : null;
  const anonymizeDestinationText = derivedAnonymizeTexPath
    ? anonymizeOutputMode === 'download_bundle'
      ? `Will be packaged with paper assets as: ${derivedAnonymizeTexPath}`
      : anonymizeOutputMode === 'in_place'
        ? `Will be added to the current paper project as: ${derivedAnonymizeTexPath}`
        : `Will be added to a new project as: ${derivedAnonymizeTexPath}`
    : null;

  const handleDetectMainTexCandidates = async () => {
    if (!analysisOverleafUrl.trim() || !analysisOverleafInviteUrl.trim()) {
      setAnalysisError('Overleaf URL and invite URL are required before detecting main .tex candidates.');
      return;
    }

    setDetectingMainTex(true);
    setAnalysisError(null);
    try {
      const candidates = await getAnalysisPaperMainFileCandidates(
        analysisOverleafUrl.trim(),
        analysisOverleafInviteUrl.trim(),
      );
      setMainTexCandidates(candidates);
      if (candidates.length === 1) {
        setSelectedMainTexPath(candidates[0]);
      }
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Failed to detect main .tex candidates');
    } finally {
      setDetectingMainTex(false);
    }
  };

  const handleDoConversion = async () => {
    if (!analysisPaper) {
      setConversionError('Create the analysis paper first.');
      setConversionMessage(null);
      return;
    }
    if (!selectedVenueId) {
      setConversionError('Choose the current venue in the analysis setup first.');
      setConversionMessage(null);
      return;
    }
    if (!targetConversionVenueId) {
      setConversionError('Choose a target conversion venue first.');
      setConversionMessage(null);
      return;
    }
    if (!targetConversionVenue?.template_id) {
      setConversionError('The selected target venue does not have a template yet.');
      setConversionMessage(null);
      return;
    }
    if (!conversionBaseNameValid) {
      setConversionError('Use only letters, numbers, dots, underscores, or hyphens for the generated file name.');
      setConversionMessage(null);
      return;
    }
    if (conversionPathConflicts) {
      setConversionError('That generated .tex file already exists in the current project. Choose a different name.');
      setConversionMessage(null);
      return;
    }
    setConversionLoading(true);
    setConversionError(null);
    setConversionJob(null);
    setConversionMessage(null);
    try {
      const job = await convertAnalysisPaper(analysisPaper.id, {
        source_venue_id: selectedVenueId,
        target_venue_id: targetConversionVenueId,
        target_template_id: targetConversionVenue.template_id,
        output_mode: conversionOutputMode,
        generated_main_tex_path: derivedConversionTexPath,
      });
      setConversionJob(job);
      if (job.output_mode === 'download_bundle') {
        setConversionMessage('Conversion completed. Your project bundle is ready to download.');
      } else {
        setConversionMessage(`Conversion completed with ${job.output_mode} output mode.`);
      }
    } catch (err) {
      setConversionError(err instanceof Error ? err.message : 'Failed to convert the paper');
    } finally {
      setConversionLoading(false);
    }
  };

  const handleDoAnonymize = async () => {
    if (!analysisPaper) {
      setAnonymizeError('Create the analysis paper first.');
      return;
    }
    if (!selectedVenueId) {
      setAnonymizeError('Choose the current venue in the analysis setup first.');
      return;
    }
    if (!anonymizeBaseNameValid) {
      setAnonymizeError('Use only letters, numbers, dots, underscores, or hyphens for the generated file name.');
      return;
    }
    setAnonymizeLoading(true);
    setAnonymizeError(null);
    setAnonymizeJob(null);
    setAnonymizeMessage(null);
    try {
      const job = await anonymizeAnalysisPaper(analysisPaper.id, {
        venue_id: selectedVenueId,
        output_mode: anonymizeOutputMode,
        generated_main_tex_path: derivedAnonymizeTexPath,
      });
      setAnonymizeJob(job);
      if (job.output_mode === 'download_bundle') {
        setAnonymizeMessage('Anonymization completed. Your project bundle is ready to download.');
      } else {
        setAnonymizeMessage(`Anonymization completed with ${job.output_mode} output mode.`);
      }
    } catch (err) {
      setAnonymizeError(err instanceof Error ? err.message : 'Failed to anonymize the paper');
    } finally {
      setAnonymizeLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      {/* Centered modal */}
      <div className="relative z-10 w-auto max-w-[95vw] h-[82vh] bg-white dark:bg-neutral-950 rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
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

        {/* Body */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left — Paper Preview */}
          <div className="w-[420px] flex-shrink-0 bg-neutral-50 dark:bg-neutral-900 overflow-hidden flex flex-col p-5">
            <div className="w-full bg-white dark:bg-neutral-950 shadow-sm rounded-2xl p-7 border border-neutral-200 dark:border-neutral-800 flex-1 overflow-y-auto">
              <div className="text-center mb-5">
                <h1 className="text-sm font-bold text-neutral-900 dark:text-white leading-snug">
                  {paper.title}
                </h1>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">Academic Research Paper</p>
              </div>
              <div className="mb-4">
                <h2 className="text-[10px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wide mb-1.5">Abstract</h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {paper.abstract ?? 'This paper presents a comprehensive study exploring the fundamental aspects of the research domain. The methodology involves rigorous analysis and systematic evaluation of existing approaches.'}
                </p>
              </div>
              <div className="space-y-3">
                {['1. Introduction','2. Related Work','3. Methodology','4. Experiments','5. Results & Discussion','6. Conclusion','7. References'].map((section) => (
                  <div key={section}>
                    <h2 className="text-[10px] font-bold text-neutral-600 dark:text-neutral-300 mb-1">{section}</h2>
                    <div className="space-y-1">
                      <div className="h-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full w-full" />
                      <div className="h-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full w-11/12" />
                      <div className="h-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full w-4/5" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right — Role Panel */}
          <div className="w-80 flex-shrink-0 border-l border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-y-auto">
            <div className="p-5">
              {(paper.role === 'host' || paper.role === 'author') && (
                <div className="mb-5 rounded-2xl border border-neutral-200 bg-gradient-to-b from-neutral-50 to-white p-3.5 shadow-sm dark:border-neutral-800 dark:from-neutral-900 dark:to-neutral-950">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
                        Paper Setup
                      </p>
                      <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
                        Switch between analysis setup and conversion setup for this paper.
                      </p>
                    </div>
                    {analysisPaper ? (
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-300">
                        <Database size={11} />
                        Ready
                      </div>
                    ) : null}
                  </div>
                  <div className="mb-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSetupView('analysis')}
                      className="rounded-xl border px-3 py-2 text-[11px] font-semibold transition"
                      style={{
                        borderColor: setupView === 'analysis' ? '#2563eb' : undefined,
                        backgroundColor: setupView === 'analysis' ? '#eff6ff' : undefined,
                        color: setupView === 'analysis' ? '#1d4ed8' : undefined,
                      }}
                    >
                      Analysis
                    </button>
                    <button
                      type="button"
                      onClick={() => setSetupView('conversion')}
                      className="rounded-xl border px-3 py-2 text-[11px] font-semibold transition"
                      style={{
                        borderColor: setupView === 'conversion' ? '#2563eb' : undefined,
                        backgroundColor: setupView === 'conversion' ? '#eff6ff' : undefined,
                        color: setupView === 'conversion' ? '#1d4ed8' : undefined,
                      }}
                    >
                      Conversion
                    </button>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    {setupView === 'analysis' && (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={handleReferenceCheck}
                            disabled={referenceLoading || !analysisPaper || !selectedVenueId}
                            className="flex items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-[11px] font-semibold text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
                          >
                            {referenceLoading ? <Loader2 size={13} className="animate-spin" /> : <BookCheck size={13} />}
                            Reference Check
                          </button>
                          <button
                            type="button"
                            onClick={handleFormatCheck}
                            disabled={formatLoading || !analysisPaper || !selectedVenueId}
                            className="flex items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-[11px] font-semibold text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
                          >
                            {formatLoading ? <Loader2 size={13} className="animate-spin" /> : <FileSearch size={13} />}
                            Format Check
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowVenueSelector((prev) => !prev)}
                          className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-300 bg-white px-3 py-2.5 text-[11px] font-semibold text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
                        >
                          <FileText size={13} />
                          {selectedVenueId ? 'Change Venue' : 'Choose Venue'}
                        </button>
                        {selectedVenueId && (
                          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-300">
                            <Building2 size={13} />
                            <span>Venue selected</span>
                          </div>
                        )}
                        {showVenueSelector && (
                          <div className="rounded-xl border border-neutral-200 bg-white p-2.5 dark:border-neutral-800 dark:bg-neutral-950">
                            <VenueSelector
                              paperId={paper.id}
                              selectedVenueId={selectedVenueId}
                              labId={labId}
                              onVenueSelected={(updated) => {
                                setSelectedVenueId(updated.venue_id ?? null);
                                setAnalysisPaper(null);
                                setShowVenueSelector(false);
                                onPaperUpdated?.(updated);
                              }}
                            />
                          </div>
                        )}
                        <button
                          type="button"
                          className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-semibold transition ${
                            analysisPaper
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-300'
                              : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 disabled:opacity-60 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800'
                          }`}
                        >
                          <Database size={13} />
                          {analysisPaper ? 'Analysis Paper Created' : 'Analysis Paper Setup'}
                        </button>
                    
                    <div className="rounded-2xl border border-neutral-200 bg-white p-3.5 shadow-sm dark:border-neutral-800 dark:bg-neutral-950">
                      <div className="mb-3">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
                          Manual Input
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                          Re-enter the Overleaf links here and save the paper into the analysis database.
                        </p>
                      </div>
                      <div className="flex flex-col gap-3">
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                            Overleaf URL
                          </label>
                          <input
                            type="url"
                            value={analysisOverleafUrl}
                            onChange={(event) => {
                              setAnalysisOverleafUrl(event.target.value);
                              setMainTexCandidates([]);
                              setSelectedMainTexPath('');
                            }}
                            placeholder="https://www.overleaf.com/project/..."
                            className="w-full rounded-xl border border-neutral-200 bg-neutral-100 px-3 py-2.5 text-xs text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-blue-400 focus:bg-neutral-100 focus:ring-2 focus:ring-blue-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-blue-500 dark:focus:bg-neutral-900 dark:focus:ring-blue-500/10"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                            Overleaf Invite URL
                          </label>
                          <input
                            type="url"
                            value={analysisOverleafInviteUrl}
                            onChange={(event) => {
                              setAnalysisOverleafInviteUrl(event.target.value);
                              setMainTexCandidates([]);
                              setSelectedMainTexPath('');
                            }}
                            placeholder="https://www.overleaf.com/project/.../invite/..."
                            className="w-full rounded-xl border border-neutral-200 bg-neutral-100 px-3 py-2.5 text-xs text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-blue-400 focus:bg-neutral-100 focus:ring-2 focus:ring-blue-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-blue-500 dark:focus:bg-neutral-900 dark:focus:ring-blue-500/10"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleDetectMainTexCandidates}
                          disabled={
                            detectingMainTex ||
                            !analysisOverleafUrl.trim() ||
                            !analysisOverleafInviteUrl.trim()
                          }
                          className="flex items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-[11px] font-semibold text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-60 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
                        >
                          {detectingMainTex ? <Loader2 size={13} className="animate-spin" /> : <FileSearch size={13} />}
                          Detect Main .tex
                        </button>
                        {mainTexCandidates.length > 0 && (
                          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-2.5 dark:border-neutral-800 dark:bg-neutral-900/50">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
                              Main .tex Candidates
                            </p>
                            <div className="mt-2 flex flex-col gap-1.5">
                              {mainTexCandidates.map((candidate) => {
                                const selected = selectedMainTexPath === candidate;
                                return (
                                  <button
                                    key={candidate}
                                    type="button"
                                    onClick={() => {
                                      setSelectedMainTexPath(candidate);
                                      setAnalysisError(null);
                                    }}
                                    className={`w-full rounded-xl border px-3 py-2 text-left text-[11px] font-mono transition ${
                                      selected
                                        ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-500/10 dark:text-blue-300'
                                        : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-200 dark:hover:bg-neutral-800'
                                    }`}
                                  >
                                    {candidate}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={handleSaveAnalysisPaper}
                          disabled={
                            creatingAnalysisPaper ||
                            !selectedVenueId ||
                            !analysisOverleafUrl.trim() ||
                            !analysisOverleafInviteUrl.trim()
                          }
                          className="flex items-center justify-center gap-2 rounded-xl bg-neutral-900 px-3 py-2.5 text-[11px] font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
                        >
                          {creatingAnalysisPaper ? <Loader2 size={13} className="animate-spin" /> : <Database size={13} />}
                          {analysisPaper ? 'Update Analysis Paper' : 'Save Analysis Paper'}
                        </button>
                      </div>
                    </div>
                      </>
                    )}
                    {setupView === 'conversion' && (
                    <div className="rounded-2xl border border-neutral-200 bg-white p-3.5 shadow-sm dark:border-neutral-800 dark:bg-neutral-950">
                      <div className="mb-3 flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
                            Conversion Setup
                          </p>
                          <p className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                            Convert this paper into another venue, or strip author information for blind review.
                          </p>
                        </div>
                        <div className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-[10px] font-semibold text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
                          <Wand2 size={11} />
                          Draft
                        </div>
                      </div>

                      {/* Sub-mode toggle */}
                      <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl border border-neutral-200 bg-neutral-50 p-1 dark:border-neutral-800 dark:bg-neutral-900">
                        {(['convert', 'anonymize'] as const).map((mode) => {
                          const active = conversionSubMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => setConversionSubMode(mode)}
                              className="rounded-lg px-3 py-1.5 text-[11px] font-semibold transition"
                              style={{
                                backgroundColor: active ? '#ffffff' : undefined,
                                color: active ? '#111827' : undefined,
                                boxShadow: active ? '0 1px 3px rgba(0,0,0,0.08)' : undefined,
                              }}
                            >
                              {mode === 'convert' ? 'Convert' : 'Anonymize'}
                            </button>
                          );
                        })}
                      </div>

                      {conversionSubMode === 'convert' && (
                      <div className="flex flex-col gap-3">
                        <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 dark:border-neutral-800 dark:bg-neutral-900/50">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
                            Current Venue
                          </p>
                          <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">
                            {currentVenue?.name ?? (selectedVenueId ? `Venue #${selectedVenueId}` : 'No venue selected')}
                          </p>
                        </div>

                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                            Target Conversion Venue
                          </label>
                          <select
                            value={targetConversionVenueId ?? ''}
                            onChange={(event) =>
                              setTargetConversionVenueId(
                                event.target.value ? Number(event.target.value) : null,
                              )
                            }
                            className="w-full rounded-xl border border-neutral-200 bg-neutral-100 px-3 py-2.5 text-xs text-neutral-900 outline-none transition focus:border-blue-400 focus:bg-neutral-100 focus:ring-2 focus:ring-blue-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white dark:focus:border-blue-500 dark:focus:bg-neutral-900 dark:focus:ring-blue-500/10"
                          >
                            <option value="">Choose a target venue</option>
                            {availableVenues
                              .filter((venue) => venue.id !== selectedVenueId)
                              .map((venue) => (
                                <option key={venue.id} value={venue.id}>
                                  {venue.name}
                                </option>
                              ))}
                          </select>
                          {targetConversionVenue ? (
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              Target: {targetConversionVenue.name}
                            </p>
                          ) : null}
                        </div>

                        <div>
                          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
                            Output Mode
                          </p>
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              { id: 'download_bundle' as const, label: 'Download', icon: <Download size={12} /> },
                              { id: 'in_place' as const, label: 'Same Project', icon: <FolderInput size={12} /> },
                              { id: 'new_project' as const, label: 'New Project', icon: <GitBranch size={12} /> },
                            ].map((option) => {
                              const active = conversionOutputMode === option.id;
                              return (
                                <button
                                  key={option.id}
                                  type="button"
                                  onClick={() => setConversionOutputMode(option.id)}
                                  className="flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-[11px] font-semibold transition"
                                  style={{ borderColor: active ? '#2563eb' : undefined }}
                                >
                                  {option.icon}
                                  {option.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                            Generated Main .tex Name
                          </label>
                          <input
                            type="text"
                            value={conversionBaseName}
                            onChange={(event) => {
                              setConversionBaseName(event.target.value);
                              setConversionError(null);
                              setConversionMessage(null);
                            }}
                            placeholder="main_converted"
                            className="w-full rounded-xl border border-neutral-200 bg-neutral-100 px-3 py-2.5 text-xs font-mono text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-blue-400 focus:bg-neutral-100 focus:ring-2 focus:ring-blue-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-blue-500 dark:focus:bg-neutral-900 dark:focus:ring-blue-500/10"
                          />
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {conversionDestinationText ?? 'Output destination will appear here once the filename is valid.'}
                          </p>
                          {loadingProjectTexFiles ? (
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">Checking current project files...</p>
                          ) : null}
                          {conversionBaseName && !conversionBaseNameValid ? (
                            <p className="text-[11px] text-red-500 dark:text-red-400">
                              Only letters, numbers, dots, underscores, and hyphens are allowed.
                            </p>
                          ) : null}
                          {derivedConversionTexPath && conversionPathConflicts ? (
                            <p className="text-[11px] text-amber-600 dark:text-amber-400">
                              `{derivedConversionTexPath}` already exists in the current project.
                            </p>
                          ) : null}
                        </div>

                        <button
                          type="button"
                          onClick={handleDoConversion}
                          disabled={conversionLoading || !analysisPaper || !selectedVenueId || !targetConversionVenueId || !conversionBaseNameValid || conversionPathConflicts}
                          className="flex items-center justify-center gap-2 rounded-xl bg-neutral-900 px-3 py-2.5 text-[11px] font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
                        >
                          {conversionLoading ? <Loader2 size={13} className="animate-spin" /> : <Wand2 size={13} />}
                          Convert
                        </button>

                        {conversionJob ? (
                          <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5 dark:border-neutral-800 dark:bg-neutral-900/60">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">Conversion Result</p>
                            <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">Job #{conversionJob.id} · {conversionJob.status}</p>
                            {conversionStageLabel ? (
                              <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">Stage: {conversionStageLabel}</p>
                            ) : null}
                            {typeof conversionJob.similarity_score === 'number' && (conversionJob.status === 'completed' || conversionJob.warnings.length > 0) ? (
                              <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                                Similarity {conversionJob.similarity_score.toFixed(2)} · warning threshold 0.60
                              </p>
                            ) : null}
                            {conversionJob.warnings.length > 0 ? (
                              <div className="mt-2 flex flex-col gap-2">
                                {conversionJob.warnings.map((warning, index) => (
                                  <div key={`${conversionJob.id}-warning-${index}`} className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 dark:border-amber-900/50 dark:bg-amber-950/30">
                                    <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">Warning</p>
                                    <p className="mt-1 text-[11px] leading-relaxed text-amber-700 dark:text-amber-200">{warning}</p>
                                  </div>
                                ))}
                              </div>
                            ) : null}
                            {conversionJob.errors.length > 0 ? (
                              <div className="mt-2 flex flex-col gap-2">
                                {conversionJob.errors.map((error, index) => (
                                  <div key={`${conversionJob.id}-error-${index}`} className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 dark:border-red-900/50 dark:bg-red-950/30">
                                    <p className="text-[10px] font-semibold uppercase tracking-wide text-red-700 dark:text-red-300">Error</p>
                                    <p className="mt-1 text-[11px] leading-relaxed text-red-700 dark:text-red-200">{error}</p>
                                  </div>
                                ))}
                              </div>
                            ) : null}
                            {conversionJob.status === 'completed' && conversionJob.output_mode === 'download_bundle' ? (
                              <a href={getConversionDownloadUrl(conversionJob.id)} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-600 hover:text-blue-500 dark:text-blue-400 dark:hover:text-blue-300">
                                <Download size={12} />
                                Download converted project
                              </a>
                            ) : null}
                          </div>
                        ) : null}
                        {conversionError ? <p className="text-[10px] text-red-500 dark:text-red-400">{conversionError}</p> : null}
                        {conversionMessage ? <p className="text-[10px] text-neutral-500 dark:text-neutral-400">{conversionMessage}</p> : null}
                      </div>
                      )}

                      {conversionSubMode === 'anonymize' && (
                      <div className="flex flex-col gap-3">
                        <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 dark:border-neutral-800 dark:bg-neutral-900/50">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">Venue</p>
                          <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">
                            {currentVenue?.name ?? (selectedVenueId ? `Venue #${selectedVenueId}` : 'No venue selected')}
                          </p>
                          <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                            Author names, affiliations, and emails will be stripped while all content is preserved.
                          </p>
                        </div>

                        <div>
                          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">Output Mode</p>
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              { id: 'download_bundle' as const, label: 'Download', icon: <Download size={12} /> },
                              { id: 'in_place' as const, label: 'Same Project', icon: <FolderInput size={12} /> },
                              { id: 'new_project' as const, label: 'New Project', icon: <GitBranch size={12} /> },
                            ].map((option) => {
                              const active = anonymizeOutputMode === option.id;
                              return (
                                <button
                                  key={option.id}
                                  type="button"
                                  onClick={() => setAnonymizeOutputMode(option.id)}
                                  className="flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-[11px] font-semibold transition"
                                  style={{ borderColor: active ? '#2563eb' : undefined }}
                                >
                                  {option.icon}
                                  {option.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                            Generated Main .tex Name
                          </label>
                          <input
                            type="text"
                            value={anonymizeBaseName}
                            onChange={(event) => {
                              setAnonymizeBaseName(event.target.value);
                              setAnonymizeError(null);
                              setAnonymizeMessage(null);
                            }}
                            placeholder="main_anonymized"
                            className="w-full rounded-xl border border-neutral-200 bg-neutral-100 px-3 py-2.5 text-xs font-mono text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-blue-400 focus:bg-neutral-100 focus:ring-2 focus:ring-blue-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-blue-500 dark:focus:bg-neutral-900 dark:focus:ring-blue-500/10"
                          />
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {anonymizeDestinationText ?? 'Output destination will appear here once the filename is valid.'}
                          </p>
                          {anonymizeBaseName && !anonymizeBaseNameValid ? (
                            <p className="text-[11px] text-red-500 dark:text-red-400">
                              Only letters, numbers, dots, underscores, and hyphens are allowed.
                            </p>
                          ) : null}
                        </div>

                        <button
                          type="button"
                          onClick={handleDoAnonymize}
                          disabled={anonymizeLoading || !analysisPaper || !selectedVenueId || !anonymizeBaseNameValid}
                          className="flex items-center justify-center gap-2 rounded-xl bg-neutral-900 px-3 py-2.5 text-[11px] font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
                        >
                          {anonymizeLoading ? <Loader2 size={13} className="animate-spin" /> : <Wand2 size={13} />}
                          Anonymize
                        </button>

                        {anonymizeJob ? (
                          <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5 dark:border-neutral-800 dark:bg-neutral-900/60">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">Anonymization Result</p>
                            <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">Job #{anonymizeJob.id} · {anonymizeJob.status}</p>
                            {anonymizeStageLabel ? (
                              <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">Stage: {anonymizeStageLabel}</p>
                            ) : null}
                            {typeof anonymizeJob.similarity_score === 'number' && (anonymizeJob.status === 'completed' || anonymizeJob.warnings.length > 0) ? (
                              <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                                Similarity {anonymizeJob.similarity_score.toFixed(2)} · warning threshold 0.60
                              </p>
                            ) : null}
                            {anonymizeJob.warnings.length > 0 ? (
                              <div className="mt-2 flex flex-col gap-2">
                                {anonymizeJob.warnings.map((warning, index) => (
                                  <div key={`${anonymizeJob.id}-warning-${index}`} className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 dark:border-amber-900/50 dark:bg-amber-950/30">
                                    <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">Warning</p>
                                    <p className="mt-1 text-[11px] leading-relaxed text-amber-700 dark:text-amber-200">{warning}</p>
                                  </div>
                                ))}
                              </div>
                            ) : null}
                            {anonymizeJob.errors.length > 0 ? (
                              <div className="mt-2 flex flex-col gap-2">
                                {anonymizeJob.errors.map((error, index) => (
                                  <div key={`${anonymizeJob.id}-error-${index}`} className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 dark:border-red-900/50 dark:bg-red-950/30">
                                    <p className="text-[10px] font-semibold uppercase tracking-wide text-red-700 dark:text-red-300">Error</p>
                                    <p className="mt-1 text-[11px] leading-relaxed text-red-700 dark:text-red-200">{error}</p>
                                  </div>
                                ))}
                              </div>
                            ) : null}
                            {anonymizeJob.status === 'completed' && anonymizeJob.output_mode === 'download_bundle' ? (
                              <a href={getConversionDownloadUrl(anonymizeJob.id)} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-600 hover:text-blue-500 dark:text-blue-400 dark:hover:text-blue-300">
                                <Download size={12} />
                                Download anonymized project
                              </a>
                            ) : null}
                          </div>
                        ) : null}
                        {anonymizeError ? <p className="text-[10px] text-red-500 dark:text-red-400">{anonymizeError}</p> : null}
                        {anonymizeMessage ? <p className="text-[10px] text-neutral-500 dark:text-neutral-400">{anonymizeMessage}</p> : null}
                      </div>
                      )}
                    </div>
                    )}
                  {analysisError && (
                    <p className="text-[10px] text-red-500 dark:text-red-400">{analysisError}</p>
                  )}
                  {referenceError && (
                    <p className="text-[10px] text-red-500 dark:text-red-400">{referenceError}</p>
                  )}
                  {formatError && (
                    <p className="text-[10px] text-red-500 dark:text-red-400">{formatError}</p>
                  )}
                  {setupView === 'analysis' && referenceReport && (
                    <div className="rounded-2xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-950">
                      <button
                        type="button"
                        onClick={() => setShowReferenceDetails((prev) => !prev)}
                        className="flex w-full items-start justify-between gap-3 p-3.5 text-left transition hover:bg-neutral-50 dark:hover:bg-neutral-900/60"
                      >
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
                            Reference Result
                          </p>
                          <p className="mt-1 text-xs text-neutral-700 dark:text-neutral-200">
                            {referenceReport.summary}
                          </p>
                          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                            Run #{referenceRun?.id} · {referenceRun?.status}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <div
                            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                              referenceReport.is_compliant
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300'
                            }`}
                          >
                            {referenceReport.is_compliant ? 'Compliant' : 'Issues Found'}
                          </div>
                          {showReferenceDetails ? (
                            <ChevronDown size={14} className="text-neutral-400" />
                          ) : (
                            <ChevronRight size={14} className="text-neutral-400" />
                          )}
                        </div>
                      </button>
                      <div className="grid grid-cols-3 gap-2 px-3.5 pb-3.5">
                        <div className="rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-900">
                          <p className="text-[10px] uppercase tracking-wide text-neutral-500 dark:text-neutral-400">Rules</p>
                          <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">{referenceReport.total_rules_checked}</p>
                        </div>
                        <div className="rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-900">
                          <p className="text-[10px] uppercase tracking-wide text-neutral-500 dark:text-neutral-400">References</p>
                          <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">{referenceReport.total_references_checked}</p>
                        </div>
                        <div className="rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-900">
                          <p className="text-[10px] uppercase tracking-wide text-neutral-500 dark:text-neutral-400">Issues</p>
                          <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">{referenceReport.references_with_issues}</p>
                        </div>
                      </div>
                      {showReferenceDetails && (
                        <div className="border-t border-neutral-200 px-3.5 py-3.5 dark:border-neutral-800">
                          <div className="grid grid-cols-2 gap-2">
                            <div className="rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-900">
                              <p className="text-[10px] uppercase tracking-wide text-neutral-500 dark:text-neutral-400">Triggered At</p>
                              <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">
                                {referenceRun ? new Date(referenceRun.triggered_at).toLocaleString() : '-'}
                              </p>
                            </div>
                            <div className="rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-900">
                              <p className="text-[10px] uppercase tracking-wide text-neutral-500 dark:text-neutral-400">Completed At</p>
                              <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">
                                {referenceRun?.completed_at ? new Date(referenceRun.completed_at).toLocaleString() : '-'}
                              </p>
                            </div>
                          </div>

                          <div className="mt-3">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
                              Violations
                            </p>
                            {referenceReport.violations.length > 0 ? (
                              <div className="mt-2 flex flex-col gap-2">
                                {referenceReport.violations.map((violation, index) => (
                                  <div
                                    key={`${violation.rule_id}-${index}`}
                                    className="rounded-xl border border-neutral-200 px-3 py-2 dark:border-neutral-800"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                                        {violation.rule_id}
                                      </p>
                                      <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-600 dark:bg-neutral-900 dark:text-neutral-300">
                                        {violation.severity}
                                      </span>
                                    </div>
                                    <p className="mt-1 text-xs text-neutral-800 dark:text-neutral-200">{violation.message}</p>
                                    {violation.location ? (
                                      <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                                        Location: {violation.location}
                                      </p>
                                    ) : null}
                                    {violation.suggestion ? (
                                      <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">{violation.suggestion}</p>
                                    ) : null}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">No violations in this run.</p>
                            )}
                            {postingComments ? (
                              <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
                                Posting reference comments to Overleaf...
                              </p>
                            ) : null}
                            {postedCommentsResult ? (
                              <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">
                                Posted {postedCommentsResult.posted_count} comment{postedCommentsResult.posted_count === 1 ? '' : 's'} to Overleaf.
                              </p>
                            ) : null}
                          </div>

                          <div className="mt-3">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
                              Rule Results
                            </p>
                            <div className="mt-2 flex flex-col gap-2">
                              {referenceReport.rule_results.map((rule) => (
                                <div
                                  key={rule.rule_id}
                                  className="rounded-xl border border-neutral-200 px-3 py-2 dark:border-neutral-800"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs font-semibold text-neutral-900 dark:text-white">{rule.rule_id}</p>
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                        rule.passed
                                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300'
                                          : 'bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300'
                                      }`}
                                    >
                                      {rule.passed ? 'Passed' : 'Failed'}
                                    </span>
                                  </div>
                                  <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                                    {rule.violations.length} violation{rule.violations.length === 1 ? '' : 's'}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {setupView === 'analysis' && formatReport && (
                    <div className="rounded-2xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-950">
                      <button
                        type="button"
                        onClick={() => setShowFormatDetails((prev) => !prev)}
                        className="flex w-full items-start justify-between gap-3 p-3.5 text-left transition hover:bg-neutral-50 dark:hover:bg-neutral-900/60"
                      >
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
                            Format Result
                          </p>
                          <p className="mt-1 text-xs text-neutral-700 dark:text-neutral-200">
                            {formatReport.summary}
                          </p>
                          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                            Run #{formatRun?.id} · {formatRun?.status}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <div
                            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                              formatReport.is_compliant
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300'
                            }`}
                          >
                            {formatReport.is_compliant ? 'Compliant' : 'Issues Found'}
                          </div>
                          {showFormatDetails ? (
                            <ChevronDown size={14} className="text-neutral-400" />
                          ) : (
                            <ChevronRight size={14} className="text-neutral-400" />
                          )}
                        </div>
                      </button>
                      <div className="grid grid-cols-3 gap-2 px-3.5 pb-3.5">
                        <div className="rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-900">
                          <p className="text-[10px] uppercase tracking-wide text-neutral-500 dark:text-neutral-400">Rules</p>
                          <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">{formatReport.total_rules_checked}</p>
                        </div>
                        <div className="rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-900">
                          <p className="text-[10px] uppercase tracking-wide text-neutral-500 dark:text-neutral-400">Passed</p>
                          <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">{formatReport.passed_rules_count}</p>
                        </div>
                        <div className="rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-900">
                          <p className="text-[10px] uppercase tracking-wide text-neutral-500 dark:text-neutral-400">Failed</p>
                          <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">{formatReport.failed_rules_count}</p>
                        </div>
                      </div>
                      {showFormatDetails && (
                        <div className="border-t border-neutral-200 px-3.5 py-3.5 dark:border-neutral-800">
                          <div className="grid grid-cols-2 gap-2">
                            <div className="rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-900">
                              <p className="text-[10px] uppercase tracking-wide text-neutral-500 dark:text-neutral-400">Triggered At</p>
                              <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">
                                {formatRun ? new Date(formatRun.triggered_at).toLocaleString() : '-'}
                              </p>
                            </div>
                            <div className="rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-900">
                              <p className="text-[10px] uppercase tracking-wide text-neutral-500 dark:text-neutral-400">Completed At</p>
                              <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">
                                {formatRun?.completed_at ? new Date(formatRun.completed_at).toLocaleString() : '-'}
                              </p>
                            </div>
                          </div>

                          <div className="mt-3">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
                              Violations
                            </p>
                            {formatReport.violations.length > 0 ? (
                              <div className="mt-2 flex flex-col gap-2">
                                {formatReport.violations.map((violation, index) => (
                                  <div
                                    key={`${violation.rule_id}-${index}`}
                                    className="rounded-xl border border-neutral-200 px-3 py-2 dark:border-neutral-800"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                                        {violation.rule_id}
                                      </p>
                                      <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-600 dark:bg-neutral-900 dark:text-neutral-300">
                                        {violation.severity}
                                      </span>
                                    </div>
                                    <p className="mt-1 text-xs text-neutral-800 dark:text-neutral-200">{violation.message}</p>
                                    {violation.location ? (
                                      <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                                        Location: {violation.location}
                                      </p>
                                    ) : null}
                                    {violation.suggestion ? (
                                      <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">{violation.suggestion}</p>
                                    ) : null}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">No violations in this run.</p>
                            )}
                            {postingFormatComments ? (
                              <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
                                Posting format comments to Overleaf...
                              </p>
                            ) : null}
                            {postedFormatCommentsResult ? (
                              <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">
                                Posted {postedFormatCommentsResult.posted_count} comment{postedFormatCommentsResult.posted_count === 1 ? '' : 's'} to Overleaf.
                              </p>
                            ) : null}
                          </div>

                          <div className="mt-3">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
                              Rule Results
                            </p>
                            <div className="mt-2 flex flex-col gap-2">
                              {formatReport.rule_results.map((rule) => (
                                <div
                                  key={rule.rule_id}
                                  className="rounded-xl border border-neutral-200 px-3 py-2 dark:border-neutral-800"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs font-semibold text-neutral-900 dark:text-white">{rule.rule_id}</p>
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                        rule.passed
                                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300'
                                          : 'bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300'
                                      }`}
                                    >
                                      {rule.passed ? 'Passed' : 'Failed'}
                                    </span>
                                  </div>
                                  <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                                    {rule.violations.length} violation{rule.violations.length === 1 ? '' : 's'}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  </div>
                </div>
              )}
              {paper.role === 'host' && (
                <HostPaperView
                  paperId={paper.id}
                  overleafUrl={paper.overleafUrl}
                  status={paper.status}
                  reviewers={paper.reviewers}
                  authors={paper.authors}
                  declinedReviewers={paper.declined_reviewers}
                  requests={paper.requests}
                  responseDeadline={paper.response_deadline}
                  round={paper.round ?? 1}
                  pastRoundReviewers={paper.past_round_reviewers ?? []}
                  onPaperUpdated={onPaperUpdated}
                  members={paper.members}
                  deadlineDate={paper.deadline_date}
                  paperTitle={paper.title}
                  venueId={paper.venue_id}
                  reviewDoneChecklist={paper.review_done_checklist}
                  labId={labId}
                />
              )}
              {paper.role === 'reviewer' && (
                <ReviewerPaperView
                  paperId={paper.id}
                  overleafUrl={paper.overleafUrl}
                  status={paper.status}
                  reviewers={paper.reviewers}
                  requests={paper.requests}
                  onPaperUpdated={onPaperUpdated}
                  onOpenChecklist={() => setShowChecklist((v) => !v)}
                  checklistOpen={showChecklist}
                  currentReviewerId={paper.currentUserId}
                />
              )}
              {paper.role === 'author' && (
                <AuthorPaperView
                  paperId={paper.id}
                  overleafUrl={paper.overleafUrl}
                  status={paper.status}
                  reviewers={paper.reviewers}
                  authorSubmissionRequest={paper.author_submission_request}
                  requests={paper.requests}
                  onPaperUpdated={onPaperUpdated}
                  venueId={paper.venue_id}
                  members={paper.members}
                  authorIds={paper.author_ids}
                  authors={paper.authors}
                  deadlineDate={paper.deadline_date}
                  responseDeadline={paper.response_deadline}
                  pastRoundReviewers={paper.past_round_reviewers ?? []}
                />
              )}
            </div>
          </div>

          {/* Checklist slide-in (reviewer only) */}
          <div className={`overflow-hidden transition-all duration-300 ease-in-out ${showChecklist ? 'w-72' : 'w-0'}`}>
            {showChecklist && <ChecklistPanel paperId={paper.id} onClose={() => setShowChecklist(false)} />}
          </div>
        </div>
      </div>
    </div>
  );
}
