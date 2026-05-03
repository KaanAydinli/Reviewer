/**
 * Paper Review v2 — frontend API client.
 *
 * Mirrors the backend ``app.papers`` module. Status enum values are the
 * uppercase strings emitted by the backend; UI helpers handle the
 * humanised labels.
 */

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';

// ---- Types ----

export type CitationCheckViolation = {
  rule: string;
  severity: 'ERROR' | 'WARNING' | 'INFO';
  message: string;
};

export type CitationCheckReport = {
  is_compliant: boolean;
  summary: string;
  violations: CitationCheckViolation[];
  total_references?: number;
  references_with_issues?: number;
};

export type CitationCheckResults = {
  run_id: number;
  status: 'completed' | 'failed';
  format: CitationCheckReport | null;
  reference: CitationCheckReport | null;
};

export type PaperStatus =
  | 'WAITING_FOR_REVIEW'
  | 'REVIEW_IN_PROGRESS'
  | 'RATE_REVIEWERS'
  | 'REVIEW_DONE'
  | 'CITATION_CHECK'
  | 'AI_REVIEW'
  | 'AI_CHECKLIST'
  | 'READY_TO_SUBMIT';

export type ReviewerStatus =
  | 'PENDING'
  | 'COMPLETED'
  | 'DECLINED'
  | 'RESCHEDULED';

export type ReviewerRequestType = 'DECLINE' | 'RESCHEDULE';
export type ReviewerRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type UserBrief = {
  id: string;
  display_name: string;
  email?: string | null;
  photo_url?: string | null;
};

export type ReviewerRequest = {
  id: string;
  type: ReviewerRequestType;
  reason: string;
  requested_date?: string | null;
  status: ReviewerRequestStatus;
  created_at: string;
  resolved_at?: string | null;
};

export type Reviewer = {
  id: string;
  user: UserBrief;
  status: ReviewerStatus;
  deadline?: string | null;
  assigned_at: string;
  completed_at?: string | null;
  reason_text?: string | null;
  round: number;
  pending_request?: ReviewerRequest | null;
};

export type PreviousRoundReviewer = {
  paper_id: string;
  round: number;
  reviewer: UserBrief;
  status: ReviewerStatus;
  assigned_at: string;
  completed_at?: string | null;
};

export type PaperMeta = {
  paper_deadline?: string | null;
  global_deadline?: string | null;
  response_deadline?: string | null;
  venue?: string | null;
  tag?: string | null;
  paper_type?: string | null;
  citation_checked: boolean;
  format_checked: boolean;
  ai_review_started_at?: string | null;
  ai_review_done_at?: string | null;
  ai_review_error?: string | null;
  checklist_state: Record<string, unknown>;
};

export type Paper = {
  id: string;
  lab_id: string;
  overleaf_url: string;
  title: string;
  status: PaperStatus;
  round: number;
  authors: UserBrief[];
  reviewers: Reviewer[];
  previous_round_reviewers: PreviousRoundReviewer[];
  meta: PaperMeta;
  ai_suggestions?: Record<string, unknown> | null;
  paper_parse_cache?: Record<string, unknown> | null;
  citation_check_results?: CitationCheckResults | null;
  venue_id?: number | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  pending_request_count: number;
};

export type Candidate = {
  user: UserBrief;
  active_count: number;
  previous_rounds?: number[];
};

export type PaperActivity = {
  id: string;
  paper_id: string;
  lab_id: string;
  actor_id?: string | null;
  event_type: string;
  payload: Record<string, unknown>;
  created_at: string;
};

export type RatingItem = {
  reviewer_id: string;
  quality_score: number;
  quantity_score: number;
  timeliness_score: number;
  reason_text: string;
};

export type AiReviewerScoreEntry = {
  user_id?: string | null;
  author: string;
  score: number;
  score_out_of?: number;
  rationale?: string | null;
  quality_score?: number;
  quantity_score?: number;
  timeliness_score?: number;
};

export type AiReviewerScorePayload = {
  source: 'ai';
  scores: AiReviewerScoreEntry[];
  score_out_of?: number;
};

export type AiReviewerScoreEntry = {
  user_id?: string | null;
  author: string;
  score: number;
  score_out_of?: number;
  rationale?: string | null;
  quality_score?: number;
  quantity_score?: number;
  timeliness_score?: number;
};

export type AiReviewerScorePayload = {
  source: 'ai';
  scores: AiReviewerScoreEntry[];
  score_out_of?: number;
};

// ---- Helpers ----

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const detail = body?.detail;
    let msg = `Request failed (${res.status})`;
    if (typeof detail === 'string') msg = detail;
    else if (Array.isArray(detail) && detail[0]?.msg) msg = detail[0].msg;
    else if (detail) msg = JSON.stringify(detail);
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

// ---- Paper CRUD ----

export const listPapers = (labId: string): Promise<Paper[]> =>
  call<Paper[]>(`/papers?lab_id=${encodeURIComponent(labId)}`);

export const getPaper = (paperId: string): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}`);

export const deletePaper = async (paperId: string): Promise<void> => {
  const res = await fetch(`${BASE_URL}/papers/${paperId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok && res.status !== 204) {
    const body = await res.json().catch(() => ({}));
    throw new Error(typeof body?.detail === 'string' ? body.detail : `Delete failed (${res.status})`);
  }
};

export const archivePaper = async (paperId: string): Promise<void> => {
  const res = await fetch(`${BASE_URL}/papers/${paperId}/archive`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok && res.status !== 204) {
    const body = await res.json().catch(() => ({}));
    throw new Error(typeof body?.detail === 'string' ? body.detail : `Archive failed (${res.status})`);
  }
};

export const createPaper = (overleafUrl: string, inviteUrl: string, labId: string, mainTexPath?: string | null): Promise<Paper> =>
  call<Paper>('/papers', {
    method: 'POST',
    body: JSON.stringify({ overleaf_url: overleafUrl, overleaf_invite_url: inviteUrl, lab_id: labId, main_tex_path: mainTexPath ?? null }),
  });

// ---- Reviewers (host) ----

export const listReviewerCandidates = (paperId: string): Promise<Candidate[]> =>
  call<Candidate[]>(`/papers/${paperId}/reviewer-candidates`);

export const assignReviewers = (
  paperId: string,
  userIds: string[],
  deadline: string,
): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/assign-reviewers`, {
    method: 'POST',
    body: JSON.stringify({ user_ids: userIds, deadline }),
  });

export const startReview = (paperId: string): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/start-review`, { method: 'POST' });

export const removeReviewer = (
  paperId: string,
  reviewerId: string,
): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/reviewers/${reviewerId}`, {
    method: 'DELETE',
  });

export const setDeadline = (
  paperId: string,
  deadline: string,
  reviewerId?: string,
): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/set-deadline`, {
    method: 'POST',
    body: JSON.stringify({ deadline, reviewer_id: reviewerId ?? null }),
  });

export const resolveReviewerRequest = (
  paperId: string,
  requestId: string,
  decision: 'APPROVE' | 'REJECT',
  newDeadline?: string,
): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/requests/${requestId}/resolve`, {
    method: 'POST',
    body: JSON.stringify({ decision, new_deadline: newDeadline ?? null }),
  });

// ---- Authors (host) ----

export const listAuthorCandidates = (paperId: string): Promise<UserBrief[]> =>
  call<UserBrief[]>(`/papers/${paperId}/author-candidates`);

export const addAuthors = (paperId: string, userIds: string[]): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/authors`, {
    method: 'POST',
    body: JSON.stringify({ user_ids: userIds }),
  });

// ---- Reviewer actions (self) ----

export const completeReview = (reviewerId: string): Promise<Paper> =>
  call<Paper>(`/reviews/${reviewerId}/complete`, { method: 'POST' });

export const declineReview = (reviewerId: string, reason: string): Promise<Paper> =>
  call<Paper>(`/reviews/${reviewerId}/decline`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });

export const rescheduleReview = (
  reviewerId: string,
  reason: string,
  requestedDate: string,
): Promise<Paper> =>
  call<Paper>(`/reviews/${reviewerId}/reschedule`, {
    method: 'POST',
    body: JSON.stringify({ reason, requested_date: requestedDate }),
  });

// ---- Author actions ----

export const submitRatings = (paperId: string, ratings: RatingItem[]): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/ratings`, {
    method: 'POST',
    body: JSON.stringify({ ratings }),
  });

export const updateChecklist = (
  paperId: string,
  checklistState: Record<string, unknown>,
  complete: boolean,
): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/checklist`, {
    method: 'POST',
    body: JSON.stringify({ checklist_state: checklistState, complete }),
  });

// ---- Round + AI ----

export const notifyReviewers = async (
  paperId: string,
  userIds: string[],
  message?: string,
): Promise<void> => {
  const res = await fetch(`${BASE_URL}/papers/${paperId}/notify-reviewers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ user_ids: userIds, message: message ?? null }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const detail = body?.detail;
    let msg = `Request failed (${res.status})`;
    if (typeof detail === 'string') msg = detail;
    else if (Array.isArray(detail) && detail[0]?.msg) msg = detail[0].msg;
    throw new Error(msg);
  }
};

export const restartRound = (paperId: string): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/restart`, { method: 'POST' });

export const updatePaperMeta = (
  paperId: string,
  fields: { venue?: string | null; tag?: string | null; paper_type?: string | null },
): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/meta`, {
    method: 'PATCH',
    body: JSON.stringify(fields),
  });

export const retryAiReview = (paperId: string): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/ai-review/retry`, { method: 'POST' });

export const retryFormatReferenceCheck = (paperId: string): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/format-check/retry`, { method: 'POST' });

export const runCitationCheck = (paperId: string): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/run-citation-check`, { method: 'POST' });

export const runFormatCheck = (paperId: string): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/run-format-check`, { method: 'POST' });

export const runAiReview = (paperId: string): Promise<Paper> =>
  call<Paper>(`/papers/${paperId}/run-ai-review`, { method: 'POST' });

// ---- Activity ----

export const listPaperActivity = (paperId: string): Promise<PaperActivity[]> =>
  call<PaperActivity[]>(`/papers/${paperId}/activity`);

export const listLabActivity = (labId: string): Promise<PaperActivity[]> =>
  call<PaperActivity[]>(`/labs/${labId}/paper-activity`);

// ---- Lab review analytics ----

export type ReviewHeatmapItem = {
  date: string;
  count: number;
};

export type ReviewerLeaderboardItem = {
  user: UserBrief;
  average_rating: number;
  rating_count: number;
  completed_review_count: number;
};

export type ReviewerRatingDetail = {
  rating_id: string;
  paper_id: string;
  paper_title: string;
  quality_score: number;
  quantity_score: number;
  timeliness_score: number;
  average_score: number;
  reason_text?: string | null;
  rater?: UserBrief | null;
  round: number;
  created_at: string;
};

export type ReviewerDetail = {
  user: UserBrief;
  average_rating: number;
  rating_count: number;
  completed_review_count: number;
  ratings: ReviewerRatingDetail[];
};

export type ReviewerScoreTimeseriesItem = {
  date: string;
  average_rating: number;
  rating_count: number;
};

export const getReviewHeatmap = (labId: string): Promise<ReviewHeatmapItem[]> =>
  call<ReviewHeatmapItem[]>(`/labs/${labId}/review-heatmap`);

export const getReviewerLeaderboard = (
  labId: string,
): Promise<ReviewerLeaderboardItem[]> =>
  call<ReviewerLeaderboardItem[]>(`/labs/${labId}/review-leaderboard`);

export const getReviewerDetail = (
  labId: string,
  userId: string,
): Promise<ReviewerDetail> =>
  call<ReviewerDetail>(`/labs/${labId}/reviewers/${userId}/review-detail`);

export const getReviewerScoreTimeseries = (
  labId: string,
  userId: string,
): Promise<ReviewerScoreTimeseriesItem[]> =>
  call<ReviewerScoreTimeseriesItem[]>(
    `/labs/${labId}/reviewers/${userId}/score-timeseries`,
  );

export type ReviewerStats = {
  on_time: number;
  missed: number;
  pending: number;
};

export type ReviewerPerformancePeriodStats = {
  assigned_count: number;
  completed_count: number;
  accepted_count: number;
  rejected_count: number;
  pending_count: number;
  acceptance_rate: number;
  rejection_rate: number;
  on_time_count: number;
  delayed_count: number;
  on_time_rate: number;
  delayed_rate: number;
  average_score: number;
  average_quality_score: number;
  average_quantity_score: number;
  average_timeliness_score: number;
};

export type ReviewerPerformanceStats = {
  overall: ReviewerPerformancePeriodStats;
  monthly: ReviewerPerformancePeriodStats;
  yearly: ReviewerPerformancePeriodStats;
};

export const getReviewerStats = (
  labId: string,
  userId: string,
): Promise<ReviewerStats> =>
  call<ReviewerStats>(`/score/lab/${labId}/reviewer/${userId}/stats`);

export const getReviewerPerformanceStats = (
  labId: string,
  userId: string,
): Promise<ReviewerPerformanceStats> =>
  call<ReviewerPerformanceStats>(
    `/score/lab/${labId}/reviewer/${userId}/performance`,
  );

// ---- UI helpers ----

export const STATUS_ORDER: PaperStatus[] = [
  'WAITING_FOR_REVIEW',
  'REVIEW_IN_PROGRESS',
  'RATE_REVIEWERS',
  'CITATION_CHECK',
  'AI_REVIEW',
  'AI_CHECKLIST',
  'REVIEW_DONE',
];

export const STATUS_LABEL: Record<PaperStatus, string> = {
  WAITING_FOR_REVIEW: 'Awaiting Reviewers',
  REVIEW_IN_PROGRESS: 'In Review',
  RATE_REVIEWERS: 'Rate Reviewers',
  REVIEW_DONE: 'Review Done',
  CITATION_CHECK: 'Format & Citation Check',
  AI_REVIEW: 'AI Review',
  AI_CHECKLIST: 'Quality Checklist',
  READY_TO_SUBMIT: 'Ready to Submit',
};

export const STATUS_TONE: Record<PaperStatus, string> = {
  WAITING_FOR_REVIEW: 'amber',
  REVIEW_IN_PROGRESS: 'blue',
  RATE_REVIEWERS: 'rose',
  REVIEW_DONE: 'violet',
  CITATION_CHECK: 'cyan',
  AI_REVIEW: 'indigo',
  AI_CHECKLIST: 'fuchsia',
  READY_TO_SUBMIT: 'sky',
};

export function statusIndex(status: PaperStatus): number {
  const index = STATUS_ORDER.indexOf(status);
  return index === -1 ? STATUS_ORDER.length : index;
}

export const REVIEWER_STATUS_LABEL: Record<ReviewerStatus, string> = {
  PENDING: 'Pending',
  COMPLETED: 'Completed',
  DECLINED: 'Declined',
  RESCHEDULED: 'Rescheduled',
};

// ---- Quality Checklist (Empirical Standards) ----

export type EmpiricalStandard = {
  id: string;
  slug: string;
  name: string;
  description: string;
  source_url?: string | null;
  question_count: number;
};

export type ChecklistQuestion = {
  id: string;
  standard_id: string;
  standard_name: string;
  standard_slug: string;
  category: string;
  prompt: string;
  order_index: number;
};

export type ChecklistAnswer = {
  question_id: string;
  answer: boolean;
  edited_by_author: boolean;
};

export type QualityChecklist = {
  paper_id: string;
  standard_ids: string[];
  ai_filled_at?: string | null;
  ai_error?: string | null;
  questions: ChecklistQuestion[];
  answers: ChecklistAnswer[];
};

export const listEmpiricalStandards = (): Promise<EmpiricalStandard[]> =>
  call<EmpiricalStandard[]>('/empirical-standards');

export const getQualityChecklist = (paperId: string): Promise<QualityChecklist> =>
  call<QualityChecklist>(`/papers/${paperId}/quality-checklist`);

export const selectQualityStandards = (
  paperId: string,
  standardIds: string[],
): Promise<QualityChecklist> =>
  call<QualityChecklist>(`/papers/${paperId}/quality-checklist/select`, {
    method: 'POST',
    body: JSON.stringify({ standard_ids: standardIds }),
  });

export const updateQualityAnswers = (
  paperId: string,
  answers: ChecklistAnswer[],
): Promise<QualityChecklist> =>
  call<QualityChecklist>(`/papers/${paperId}/quality-checklist/answers`, {
    method: 'POST',
    body: JSON.stringify({ answers }),
  });

export const triggerQualityAiFill = (paperId: string): Promise<QualityChecklist> =>
  call<QualityChecklist>(`/papers/${paperId}/quality-checklist/ai-fill`, {
    method: 'POST',
  });

export const ACTIVITY_LABEL: Record<string, string> = {
  'paper.created': 'Paper created',
  'paper.archived': 'Paper archived',
  'paper.restarted': 'New round started',
  'reviewers.assigned': 'Reviewers assigned',
  'deadline.updated': 'Deadline updated',
  'reviewer.completed': 'Reviewer completed',
  'reviewer.declined': 'Reviewer declined',
  'reviewer.rescheduled': 'Reschedule requested',
  'reviewer.request_resolved': 'Request resolved',
  'ratings.submitted': 'Ratings submitted',
  'citation.checked': 'Format & citation check passed',
  'ai_review.started': 'AI review started',
  'ai_review.done': 'AI review completed',
  'ai_review.failed': 'AI review failed',
  'ai_review.scored': 'AI scored reviewers',
  'checklist.completed': 'Checklist completed',
  'paper.ready_to_submit': 'Ready to submit',
  'paper.status_changed': 'Status changed',
  'author.notified_reviewers': 'Authors notified reviewers',
};
