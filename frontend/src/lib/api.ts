const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';

export function apiUrl(path: string): string {
  return `${BASE_URL}${path}`;
}

// ---- Types ----

export type ReviewerInfo = {
  id: string;
  name: string;
  avatar: string;
  email: string;
  deadline?: string;
  review_complete?: boolean;
};

export type ReviewerRequestOut = {
  type: 'decline' | 'reschedule' | 'assignment';
  reason: string;
  requested_date?: string;
  status: 'pending' | 'approved' | 'rejected' | 'accepted' | 'declined';
  reviewer_info: ReviewerInfo;
};

export type AuthorSubmissionRequestOut = {
  requested_by_user_id: string;
  requested_by_name: string;
  status: 'pending' | 'approved' | 'rejected';
  requested_at: string;
  resolved_at?: string;
};

export type UserNotification = {
  id: string;
  reviewer_id: string;
  message: string;
  paper_id?: string;
  created_at: string;
  read: boolean;
};

export type CalendarEvent = {
  id: string;
  title: string;
  date: string; // 'YYYY-MM-DD'
  type:
    | 'paper_deadline'
    | 'review_deadline'
    | 'response_deadline'
    | 'review_start'
    | 'conference'
    | 'meeting'
    | 'workshop'
    | 'other'
    | 'custom';
  color: string;
  paper_id?: string;
  reviewer_id?: string;
  description?: string;
  range_start?: string;
};

export type PaperStatus =
  | 'reviewer_assignment'
  | 'venue_decision'
  | 'in_review'
  | 'review_done'
  | 'accepted'
  | 'rejected'
  | 'change_required';

export type PastRoundInfo = {
  round: number;
  reviewers: ReviewerInfo[];
};

export type ReviewDoneChecklist = {
  ai_review_done: boolean;
  reference_check_done: boolean;
  format_check_done: boolean;
  reviewer_review_done: boolean;
};

export type PaperOut = {
  id: string;
  title: string;
  status: PaperStatus;
  overleaf_url: string;
  overleaf_invite_url?: string;
  venue_id?: number | null;
  abstract?: string;
  author_ids: string[];
  authors: string[];
  reviewer_count: number;
  reviewers: ReviewerInfo[];
  declined_reviewers: ReviewerInfo[];
  requests?: ReviewerRequestOut[];
  author_submission_request?: AuthorSubmissionRequestOut;
  deadline_date?: string;
  response_deadline?: string;
  round: number;
  past_round_reviewers: PastRoundInfo[];
  review_done_checklist?: ReviewDoneChecklist;
};

export type ReviewerStats = {
  reviewer_id: string;
  name: string;
  avatar: string;
  email: string;
  active_paper_count: number;
  papers: PaperOut[];
};

export type AnalysisPaperOut = {
  id: string;
  main_paper_id: string;
  venue_id: number;
  lab_id: string;
  overleaf_url: string;
  overleaf_invite_url: string;
  main_tex_path?: string | null;
  title?: string | null;
  word_count?: number | null;
  page_count?: number | null;
  citation_style?: string | null;
  is_converted: boolean;
  deadline?: string | null;
  status: string;
  created_at: string;
};

export type CreateAnalysisPaperRequest = {
  title: string;
  lab_id: string;
  venue_id: number;
  overleaf_url: string;
  overleaf_invite_url: string;
  main_tex_path?: string;
};

export type UpdateAnalysisPaperRequest = {
  title?: string;
  venue_id?: number;
  overleaf_url?: string;
  overleaf_invite_url?: string;
  main_tex_path?: string;
};

export type AnalysisViolation = {
  rule_id: string;
  severity: string;
  message: string;
  suggestion: string;
  location: string;
  start_line?: number | null;
  end_line?: number | null;
};

export type AnalysisRuleResult = {
  rule_id: string;
  passed: boolean;
  violations: AnalysisViolation[];
};

export type ReferenceReportOut = {
  is_compliant: boolean;
  summary: string;
  total_rules_checked: number;
  total_references_checked: number;
  references_with_issues: number;
  violations: AnalysisViolation[];
  rule_results: AnalysisRuleResult[];
};

export type FormatReportOut = {
  is_compliant: boolean;
  summary: string;
  total_rules_checked: number;
  passed_rules_count: number;
  failed_rules_count: number;
  violations: AnalysisViolation[];
  rule_results: AnalysisRuleResult[];
};

export type AnalysisRunOut = {
  id: number;
  paper_id: string;
  triggered_by: string;
  triggered_at: string;
  completed_at?: string | null;
  status: string;
  check_type: 'format' | 'reference' | 'both';
  format_report?: FormatReportOut | null;
  reference_report?: ReferenceReportOut | null;
};

export type PostedCommentsOut = {
  run_id: number;
  posted_count: number;
};

export type AnalysisRunSummaryOut = {
  id: number;
  paper_id: string;
  triggered_by: string;
  triggered_at: string;
  completed_at?: string | null;
  status: string;
  check_type: 'format' | 'reference' | 'both';
  violation_count: number;
};

export type ConversionJobOut = {
  id: number;
  paper_id: string;
  output_paper_id?: string | null;
  triggered_by: string;
  triggered_at: string;
  completed_at?: string | null;
  status: string;
  stage?: string | null;
  output_mode?: 'in_place' | 'new_project' | 'download_bundle' | null;
  output_url?: string | null;
  output_main_tex_path?: string | null;
  output_bundle_path?: string | null;
  output_tex?: string | null;
  similarity_score?: number | null;
  attempts?: number | null;
  errors: string[];
  warnings: string[];
};

// ---- Helpers ----

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: res.statusText }));
    let errorMsg: string;
    if (typeof error?.detail === 'string') {
      errorMsg = error.detail;
    } else if (Array.isArray(error?.detail) && error.detail.length > 0) {
      errorMsg = error.detail[0]?.msg || 'Validation error';
    } else if (error?.detail) {
      errorMsg = JSON.stringify(error.detail);
    } else {
      // Non-standard error body (e.g. {message, candidates}) — stringify whole response
      errorMsg = JSON.stringify(error);
    }
    throw new Error(errorMsg);
  }
  if (res.status === 204 || res.headers.get('content-length') === '0') {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

// ---- Paper endpoints ----

export const getAllPapers = (labId?: string): Promise<PaperOut[]> => {
  const params = new URLSearchParams();
  if (labId) params.set('lab_id', labId);
  const query = params.toString();
  return apiFetch<PaperOut[]>(`/papers${query ? `?${query}` : ''}`);
};

export type CreatePaperRequest = {
  title: string;
  overleaf_url: string;
  overleaf_invite_url: string;
  author_ids?: string[];
  authors?: string[];
  lab_id?: string;
};

export const createPaper = (req: CreatePaperRequest): Promise<PaperOut> =>
  apiFetch<PaperOut>('/papers', {
    method: 'POST',
    body: JSON.stringify(req),
  });

export const getPaper = (paperId: string): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}`);

export const getPaperReviewers = (paperId: string): Promise<ReviewerInfo[]> =>
  apiFetch<ReviewerInfo[]>(`/papers/${paperId}/reviewers`);

export const updatePaperStatus = (paperId: string, status: PaperStatus): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });

export const setPaperVenue = (paperId: string, venueId: number): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/venue`, {
    method: 'PATCH',
    body: JSON.stringify({ venue_id: venueId }),
  });

export const setResponseDeadline = (paperId: string, responseDeadline: string): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/response-deadline`, {
    method: 'PATCH',
    body: JSON.stringify({ response_deadline: responseDeadline }),
  });

export const recordRoundOutcome = (
  paperId: string,
  decision: 'accepted' | 'rejected' | 'change_required',
  venue?: string,
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/outcome`, {
    method: 'POST',
    body: JSON.stringify({ decision, venue }),
  });

export const startNewRound = (paperId: string): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/new-round`, { method: 'POST' });

export const triggerAiReview = (paperId: string): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/ai-review`, { method: 'POST' });

export const triggerFormatCheck = (paperId: string): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/format-check`, { method: 'POST' });

export const triggerReferenceCheck = (paperId: string): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/reference-check`, { method: 'POST' });

export const assignReviewer = (
  paperId: string,
  reviewerId: string,
  deadlineDate: string,
  responseDeadline?: string,
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/reviewers`, {
    method: 'POST',
    body: JSON.stringify({
      reviewer_id: reviewerId,
      deadline_date: deadlineDate,
      response_deadline: responseDeadline,
    }),
  });

export const unassignReviewer = (paperId: string, reviewerId: string): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/reviewers/${reviewerId}`, {
    method: 'DELETE',
  });

export const submitReviewerRequest = (
  paperId: string,
  reviewerId: string,
  type: 'decline' | 'reschedule',
  reason: string,
  requestedDate?: string,
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/reviewers/${reviewerId}/requests`, {
    method: 'POST',
    body: JSON.stringify({ type, reason, requested_date: requestedDate }),
  });

export const respondToAssignment = (
  paperId: string,
  reviewerId: string,
  accept: boolean,
  reason?: string,
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/reviewers/${reviewerId}/respond`, {
    method: 'POST',
    body: JSON.stringify({ accept, reason }),
  });

export const resolveReviewerRequest = (
  paperId: string,
  reviewerId: string,
  accept: boolean,
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/reviewers/${reviewerId}/requests/resolve`, {
    method: 'POST',
    body: JSON.stringify({ accept }),
  });

export const recordSubmissionDecision = (
  paperId: string,
  decision: 'accepted' | 'rejected' | 'change_required',
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/submission-decision`, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });

export const markReviewerCompletion = (
  paperId: string,
  reviewerId: string,
  completed = true,
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/reviewers/${reviewerId}/complete`, {
    method: 'POST',
    body: JSON.stringify({ completed }),
  });

export const createAuthorSubmissionRequest = (paperId: string): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/submission-request`, {
    method: 'POST',
  });

export const resolveAuthorSubmissionRequest = (
  paperId: string,
  accept: boolean,
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/submission-request/resolve`, {
    method: 'POST',
    body: JSON.stringify({ accept }),
  });

// ---- Reviewer endpoints ----

export const getReviewerStats = (reviewerId: string): Promise<ReviewerStats> =>
  apiFetch<ReviewerStats>(`/reviewers/${reviewerId}/stats`);

export const getReviewerNotifications = (reviewerId: string): Promise<UserNotification[]> =>
  apiFetch<UserNotification[]>(`/reviewers/${reviewerId}/notifications`);

export const dismissNotification = (reviewerId: string, notificationId: string): Promise<void> =>
  apiFetch<void>(`/reviewers/${reviewerId}/notifications/${notificationId}`, {
    method: 'DELETE',
  });

export const markNotificationRead = (
  notificationId: string,
): Promise<{ id: string; is_read: boolean }> =>
  apiFetch<{ id: string; is_read: boolean }>(`/notifications/${notificationId}/read`, {
    method: 'PATCH',
  });

export const markNotificationImportant = (
  notificationId: string,
  isImportant: boolean,
): Promise<{ id: string; is_important: boolean }> =>
  apiFetch<{ id: string; is_important: boolean }>(`/notifications/${notificationId}/important`, {
    method: 'PATCH',
    body: JSON.stringify({ is_important: isImportant }),
  });

export const deleteNotification = (notificationId: string): Promise<{ ok: boolean }> =>
  apiFetch<{ ok: boolean }>(`/notifications/${notificationId}`, {
    method: 'DELETE',
  });

export const deleteAllNotificationsForUser = (userId: string): Promise<{ ok: boolean }> =>
  apiFetch<{ ok: boolean }>(`/notifications/user/${userId}`, {
    method: 'DELETE',
  });

// ---- Auth endpoints ----

function parseErrorDetail(detail: any, defaultMsg: string): string {
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    const rawMsg = detail[0]?.msg || defaultMsg;
    return rawMsg.charAt(0).toUpperCase() + rawMsg.slice(1);
  }
  return defaultMsg;
}

export async function login(email: string, password: string) {
  const res = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(parseErrorDetail(data.detail, 'Login failed'));
  return data;
}

export async function register(email: string, password: string) {
  const res = await fetch(`${BASE_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(parseErrorDetail(data.detail, 'Register failed'));
  return data;
}

export async function getCurrentUser() {
  try {
    const res = await fetch(`${BASE_URL}/auth/me`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (error) {
    console.error('Failed to fetch current user:', error);
    return null;
  }
}

export async function logoutUser() {
  try {
    await fetch(`${BASE_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
  } catch (error) {
    console.error('Logout failed:', error);
  } finally {
    // SECURE LOGOUT: Clear all local storage to ensure no session remnants
    if (typeof window !== 'undefined') {
      localStorage.clear();
      sessionStorage.clear();
      // If any other client-side cookies or tokens were set manually, clear them here.
    }
  }
}

export async function updateProfile(data: {
  display_name?: string;
  university?: string;
  photo_url?: string;
  language?: string;
  region?: string;
}) {
  const res = await fetch(`${BASE_URL}/auth/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  const resData = await res.json();
  if (!res.ok) throw new Error(parseErrorDetail(resData.detail, 'Failed to update profile'));
  return resData;
}

export async function changePassword(oldPassword: string, newPassword: string) {
  const res = await fetch(`${BASE_URL}/auth/change-password`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
  });
  const resData = await res.json();
  if (!res.ok) throw new Error(parseErrorDetail(resData.detail, 'Failed to change password'));
  return resData;
}

export async function deleteAccount(password: string) {
  const res = await fetch(`${BASE_URL}/auth/me`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ password }),
  });
  const resData = await res.json();
  if (!res.ok) throw new Error(parseErrorDetail(resData.detail, 'Failed to delete account'));
  return resData;
}

export async function deleteLab() {
  const res = await fetch(`${BASE_URL}/labs/settings`, {
    method: 'DELETE',
    credentials: 'include',
  });
  const resData = await res.json();
  if (!res.ok) throw new Error(parseErrorDetail(resData.detail, 'Failed to delete lab'));
  return resData;
}

export async function forgotPassword(email: string) {
  const res = await fetch(`${BASE_URL}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(parseErrorDetail(data.detail, 'Failed to send reset link'));
  return data;
}

export async function resetPassword(token: string, newPassword: string) {
  const res = await fetch(`${BASE_URL}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, new_password: newPassword }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(parseErrorDetail(data.detail, 'Failed to reset password'));
  return data;
}

// ---- Calendar ----

export async function getCalendarEvents(
  reviewerId?: string,
  userName?: string,
  labId?: string,
): Promise<CalendarEvent[]> {
  const query = new URLSearchParams();
  if (reviewerId) query.set('reviewer_id', reviewerId);
  if (userName) query.set('user_name', userName);
  if (labId) query.set('lab_id', labId);
  const params = query.toString() ? `?${query.toString()}` : '';
  const res = await fetch(`${BASE_URL}/calendar${params}`, {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to fetch calendar events');
  return res.json();
}

export async function createCalendarEvent(body: {
  title: string;
  date: string;
  type?:
    | 'paper_deadline'
    | 'review_deadline'
    | 'response_deadline'
    | 'review_start'
    | 'conference'
    | 'meeting'
    | 'workshop'
    | 'other'
    | 'custom';
  color?: string;
  paper_id?: string;
  reviewer_id?: string;
  description?: string;
  range_start?: string;
}): Promise<CalendarEvent> {
  const res = await fetch(`${BASE_URL}/calendar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('Failed to create calendar event');
  return res.json();
}

export async function deleteCalendarEvent(eventId: string): Promise<void> {
  const res = await fetch(`${BASE_URL}/calendar/${eventId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to delete calendar event');
}

export async function updateCalendarEventDate(
  eventId: string,
  date: string,
): Promise<CalendarEvent> {
  const res = await fetch(`${BASE_URL}/calendar/${eventId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ date }),
  });
  if (!res.ok) throw new Error('Failed to update calendar event date');
  return res.json();
}

// ---- Paper Analysis ----

export const listCitationStyles = (): Promise<CitationStyleOut[]> =>
  apiFetch<CitationStyleOut[]>('/paper-analysis/citation-styles');

export const listTemplates = (labId?: string): Promise<TemplateOut[]> =>
  apiFetch<TemplateOut[]>(`/paper-analysis/templates${labId ? `?lab_id=${labId}` : ''}`);

export const createTemplate = (body: CreateTemplateRequest): Promise<TemplateOut> =>
  apiFetch<TemplateOut>('/paper-analysis/templates', {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const extractTemplate = (templateId: number, mainFile?: string): Promise<TemplateExtractOut> =>
  apiFetch<TemplateExtractOut>(`/paper-analysis/templates/${templateId}/extract`, {
    method: 'POST',
    body: mainFile ? JSON.stringify({ main_file: mainFile }) : undefined,
  });

export const getTemplateMainFileCandidates = (templateId: number): Promise<string[]> =>
  apiFetch<string[]>(`/paper-analysis/templates/${templateId}/main-file-candidates`);

export const deleteTemplate = (templateId: number): Promise<void> =>
  apiFetch<void>(`/paper-analysis/templates/${templateId}`, { method: 'DELETE' });

export const retryTemplate = (templateId: number, mainFile?: string): Promise<TemplateExtractOut> =>
  apiFetch<TemplateExtractOut>(`/paper-analysis/templates/${templateId}/retry`, {
    method: 'POST',
    body: JSON.stringify({ main_file: mainFile ?? null }),
  });

export const updateTemplateSpec = (templateId: number, spec: VenueSpecIn): Promise<TemplateOut> =>
  apiFetch<TemplateOut>(`/paper-analysis/templates/${templateId}/spec`, {
    method: 'PUT',
    body: JSON.stringify(spec),
  });

export const updateTemplateBibStyles = (templateId: number, accepted_bib_styles: string[]): Promise<TemplateOut> =>
  apiFetch<TemplateOut>(`/paper-analysis/templates/${templateId}/bib-styles`, {
    method: 'PUT',
    body: JSON.stringify({ accepted_bib_styles }),
  });

export const registerTemplate = (body: RegisterTemplateRequest): Promise<TemplateExtractOut> =>
  apiFetch<TemplateExtractOut>('/paper-analysis/templates/register', {
    method: 'POST',
    body: JSON.stringify(body),
  });

export type TemplateCopyRequest = { name: string; main_file?: string; lab_id?: string };

export const copyTemplate = (templateId: number, body: TemplateCopyRequest): Promise<TemplateExtractOut> =>
  apiFetch<TemplateExtractOut>(`/paper-analysis/templates/${templateId}/copy`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const getFormatSpec = (id: number): Promise<FormatSpecOut> =>
  apiFetch<FormatSpecOut>(`/paper-analysis/format-specs/${id}`);

export const getReferenceSpec = (id: number): Promise<ReferenceSpecOut> =>
  apiFetch<ReferenceSpecOut>(`/paper-analysis/reference-specs/${id}`);

export type VenueCopyRequest = { name: string; slug: string };
export const copyVenue = (venueId: number, body: VenueCopyRequest): Promise<VenueDetailOut> =>
  apiFetch<VenueDetailOut>(`/paper-analysis/venues/${venueId}/copy`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const updateFormatSpec = (venueId: number, body: VenueSpecIn): Promise<FormatSpecOut> =>
  apiFetch<FormatSpecOut>(`/paper-analysis/venues/${venueId}/format-spec`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });

export const updateReferenceSpec = (venueId: number, body: VenueRefSpecIn): Promise<ReferenceSpecOut> =>
  apiFetch<ReferenceSpecOut>(`/paper-analysis/venues/${venueId}/reference-spec`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });

export const listVenues = (labId?: string): Promise<VenueOut[]> =>
  apiFetch<VenueOut[]>(`/paper-analysis/venues${labId ? `?lab_id=${labId}` : ''}`);

export const deleteVenue = (venueId: number): Promise<void> =>
  apiFetch<void>(`/paper-analysis/venues/${venueId}`, { method: 'DELETE' });

export const listAnalysisPapers = (labId?: string, venueId?: number): Promise<AnalysisPaperOut[]> => {
  const params = new URLSearchParams();
  if (labId) params.set('lab_id', labId);
  if (typeof venueId === 'number') params.set('venue_id', String(venueId));
  const query = params.toString();
  return apiFetch<AnalysisPaperOut[]>(`/paper-analysis/papers${query ? `?${query}` : ''}`);
};

export const createAnalysisPaper = (body: CreateAnalysisPaperRequest): Promise<AnalysisPaperOut> =>
  apiFetch<AnalysisPaperOut>('/paper-analysis/papers', {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const updateAnalysisPaper = (
  paperId: string,
  body: UpdateAnalysisPaperRequest,
): Promise<AnalysisPaperOut> =>
  apiFetch<AnalysisPaperOut>(`/paper-analysis/papers/${paperId}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });

export const getAnalysisPaperMainFileCandidates = (
  overleafUrl: string,
  overleafInviteUrl: string,
): Promise<string[]> =>
  apiFetch<string[]>('/paper-analysis/papers/main-file-candidates', {
    method: 'POST',
    body: JSON.stringify({
      overleaf_url: overleafUrl,
      overleaf_invite_url: overleafInviteUrl,
    }),
  });

export const getAnalysisPaperProjectTexFiles = (paperId: string): Promise<string[]> =>
  apiFetch<string[]>(`/paper-analysis/papers/${paperId}/project-tex-files`);

export const runReferenceCheck = (paperId: string, venueId: number): Promise<AnalysisRunOut> =>
  apiFetch<AnalysisRunOut>(`/paper-analysis/papers/${paperId}/analysis/run-reference-check`, {
    method: 'POST',
    body: JSON.stringify({ venue_id: venueId }),
  });

export const runFormatCheck = (paperId: string, venueId: number): Promise<AnalysisRunOut> =>
  apiFetch<AnalysisRunOut>(`/paper-analysis/papers/${paperId}/analysis/run-format-check`, {
    method: 'POST',
    body: JSON.stringify({ venue_id: venueId }),
  });

export const listAnalysisRuns = (paperId: string): Promise<AnalysisRunSummaryOut[]> =>
  apiFetch<AnalysisRunSummaryOut[]>(`/paper-analysis/papers/${paperId}/analysis`);

export const getAnalysisRun = (runId: number): Promise<AnalysisRunOut> =>
  apiFetch<AnalysisRunOut>(`/paper-analysis/analysis/${runId}`);

export const getConversionJob = (jobId: number): Promise<ConversionJobOut> =>
  apiFetch<ConversionJobOut>(`/paper-analysis/conversions/${jobId}`);

export const getConversionDownloadUrl = (jobId: number): string =>
  apiUrl(`/paper-analysis/conversions/${jobId}/download`);

export const convertAnalysisPaper = (
  paperId: string,
  body: {
    source_venue_id: number;
    target_venue_id: number;
    target_template_id: number;
    output_mode: 'download_bundle' | 'in_place' | 'new_project';
    generated_main_tex_path?: string;
  },
): Promise<ConversionJobOut> =>
  apiFetch<ConversionJobOut>(`/paper-analysis/papers/${paperId}/convert`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const anonymizeAnalysisPaper = (
  paperId: string,
  body: {
    venue_id: number;
    output_mode: 'download_bundle' | 'in_place' | 'new_project';
    generated_main_tex_path?: string;
  },
): Promise<ConversionJobOut> =>
  apiFetch<ConversionJobOut>(`/paper-analysis/papers/${paperId}/anonymize`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const postReferenceComments = (runId: number): Promise<PostedCommentsOut> =>
  apiFetch<PostedCommentsOut>(`/paper-analysis/analysis/${runId}/post-reference-comments`, {
    method: 'POST',
  });

export const postFormatComments = (runId: number): Promise<PostedCommentsOut> =>
  apiFetch<PostedCommentsOut>(`/paper-analysis/analysis/${runId}/post-format-comments`, {
    method: 'POST',
  });

export const getVenue = (id: number): Promise<VenueDetailOut> =>
  apiFetch<VenueDetailOut>(`/paper-analysis/venues/${id}`);

export const createVenue = (body: CreateVenueRequest): Promise<VenueDetailOut> =>
  apiFetch<VenueDetailOut>('/paper-analysis/venues', {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const createVenueFromTemplate = (body: CreateVenueFromTemplateRequest): Promise<VenueDetailOut> =>
  apiFetch<VenueDetailOut>('/paper-analysis/venues/from-template', {
    method: 'POST',
    body: JSON.stringify(body),
  });

export type CitationStyleOut = {
  id: number;
  name: string;
  slug: string;
  bib_names: string[];
};

export type VenueOut = {
  id: number;
  name: string;
  slug: string;
  description?: string;
  template_id?: number;
  template_name?: string;
  format_spec_id?: number;
  reference_spec_id?: number;
  document_class?: string;
  detected_bib_style?: string;
  paper_count: number;
  is_system: boolean;
  is_active: boolean;
  created_at: string;
};

export type CreateTemplateRequest = {
  name: string;
  slug: string;
  git_url: string;
  is_system?: boolean;
};

export type VenueSpecIn = {
  required_document_class?: string;
  required_class_options?: string[];
  forbidden_class_options?: string[];
  allowed_class_options?: string[];
  required_packages?: string[];
  forbidden_packages?: string[];
  required_font_size_pt?: number;
  required_column_count?: number;
  required_paper_size?: string;
  min_pages?: number;
  max_pages?: number;
  min_words?: number;
  max_words?: number;
  word_count_target?: string;
  include_references_in_word_count?: boolean;
  include_appendices_in_word_count?: boolean;
  include_footnotes_in_word_count?: boolean;
  title_required?: boolean;
  min_authors?: number;
  required_sections?: string[];
  section_order?: string[];
  allow_geometry_override?: boolean;
  allow_margin_setlength?: boolean;
  allow_line_spacing_override?: boolean;
  allow_negative_vspace?: boolean;
  allow_fontsize_override?: boolean;
  llm_inferred?: string[];
  llm_notes?: string[];
};

export type VenueRefSpecIn = {
  citation_ordering?: string;
  verify_via_crossref?: boolean;
  accepted_style_ids?: number[];
  description?: string;
};

export type CreateVenueFromTemplateRequest = {
  template_id: number;
  name: string;
  slug: string;
  description?: string;
  lab_id?: string;
  format_spec: VenueSpecIn;
  reference_spec: VenueRefSpecIn;
};

export type CreateVenueRequest = {
  name: string;
  slug: string;
  description?: string;
  lab_id?: string;
  format_spec: VenueSpecIn;
  reference_spec: VenueRefSpecIn;
};

export type TemplateExtractOut = TemplateOut & {
  format_spec_draft: Omit<FormatSpecOut, 'id' | 'created_at'>;
  detected_bib_style?: string;
  detected_bib_style_confidence?: number;
  unresolvable: string[];
};

export type TemplateOut = {
  id: number;
  name: string;
  slug: string;
  git_url: string;
  invite_url?: string;
  main_file?: string;
  spec_override?: VenueSpecIn;
  detected_bib_style?: string;
  detected_bib_style_confidence?: number;
  accepted_bib_styles: string[];
  unresolvable: string[];
  status: 'pending' | 'ready' | 'failed';
  is_system: boolean;
  created_by?: string;
  last_synced_at?: string;
  created_at: string;
};

export type RegisterTemplateRequest = {
  name: string;
  overleaf_input: string;
  invite_url: string;
  is_system?: boolean;
  lab_id?: string;
};

export type VenueDetailOut = VenueOut & {
  format_spec?: FormatSpecOut;
  reference_spec?: ReferenceSpecOut;
};

export type ReferenceSpecOut = {
  id: number;
  citation_ordering: 'NONE' | 'NUMBERED' | 'AUTHOR_YEAR';
  verify_via_crossref: boolean;
  description?: string;
  accepted_styles: CitationStyleOut[];
  created_at: string;
};

export type FormatSpecOut = {
  id: number;
  source_template_id?: number;
  required_document_class?: string;
  required_class_options?: string[];
  forbidden_class_options?: string[];
  allowed_class_options?: string[];
  required_packages?: string[];
  forbidden_packages?: string[];
  required_font_size_pt?: number;
  required_column_count?: number;
  required_paper_size?: string;
  min_pages: number;
  max_pages?: number;
  min_words: number;
  max_words?: number;
  word_count_target: string;
  include_references_in_word_count: boolean;
  include_appendices_in_word_count: boolean;
  include_footnotes_in_word_count: boolean;
  title_required: boolean;
  min_authors: number;
  required_sections?: string[];
  section_order?: string[];
  allow_geometry_override: boolean;
  allow_margin_setlength: boolean;
  allow_line_spacing_override: boolean;
  allow_negative_vspace: boolean;
  allow_fontsize_override: boolean;
  llm_inferred?: string[];
  llm_notes?: string[];
  created_at: string;
};
