const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';

export function apiUrl(path: string): string {
  return `${BASE_URL}${path}`;
}

// ---- Shared types ----

export type UserNotification = {
  id: string;
  user_id?: string;
  reviewer_id?: string;
  type?: string;
  message: string;
  paper_id?: string;
  created_at: string;
  is_read?: boolean;
  is_important?: boolean;
};

export type CalendarEvent = {
  id: string;
  title: string;
  date: string;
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

export type AnalysisPaperOut = {
  id: string;
  lab_id: string;
  venue_id?: number | null;
  overleaf_url: string;
  overleaf_invite_url: string;
  main_tex_path?: string | null;
  title: string;
  status: string;
  created_at: string;
};

export type CreateAnalysisPaperRequest = {
  title: string;
  lab_id: string;
  venue_id?: number;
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
  status?: string;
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
  job_type: 'convert' | 'anonymize';
  source_venue_id?: number | null;
  target_venue_id?: number | null;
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

// ---- Notifications ----

export const getUserNotifications = (userId: string): Promise<UserNotification[]> =>
  apiFetch<UserNotification[]>(`/notifications/${userId}`);

export const markNotificationRead = (
  notificationId: string,
): Promise<UserNotification | null> =>
  apiFetch<UserNotification | null>(`/notifications/${notificationId}/read`, {
    method: 'PATCH',
  });

export const markNotificationImportant = (
  notificationId: string,
  isImportant: boolean,
): Promise<UserNotification | null> =>
  apiFetch<UserNotification | null>(`/notifications/${notificationId}/important`, {
    method: 'PATCH',
    body: JSON.stringify({ is_important: isImportant }),
  });

export const deleteNotification = (notificationId: string): Promise<{ ok: boolean }> =>
  apiFetch<{ ok: boolean }>(`/notifications/${notificationId}`, { method: 'DELETE' });

export const deleteAllNotificationsForUser = (
  userId: string,
): Promise<{ ok: boolean }> =>
  apiFetch<{ ok: boolean }>(`/notifications/user/${userId}`, { method: 'DELETE' });

// ---- Calendar ----

export async function getCalendarEvents(
  reviewerId?: string,
  userName?: string,
  labId?: string,
): Promise<CalendarEvent[]> {
  if (!labId) return [];
  const query = new URLSearchParams({ lab_id: labId });
  if (reviewerId) query.set('reviewer_id', reviewerId);
  if (userName) query.set('user_name', userName);
  return apiFetch<CalendarEvent[]>(`/calendar?${query.toString()}`);
}

export async function createCalendarEvent(body: {
  lab_id: string;
  title: string;
  date: string;
  type?: CalendarEvent['type'];
  color?: string;
  paper_id?: string;
  reviewer_id?: string;
  description?: string;
  range_start?: string;
}): Promise<CalendarEvent> {
  return apiFetch<CalendarEvent>('/calendar', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function deleteCalendarEvent(eventId: string): Promise<void> {
  await apiFetch<void>(`/calendar/${eventId}`, { method: 'DELETE' });
}

export async function updateCalendarEventDate(
  eventId: string,
  date: string,
): Promise<CalendarEvent> {
  return apiFetch<CalendarEvent>(`/calendar/${eventId}`, {
    method: 'PATCH',
    body: JSON.stringify({ date }),
  });
}

// ---- Auth ----

function parseErrorDetail(detail: unknown, defaultMsg: string): string {
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    const first = detail[0] as { msg?: string } | undefined;
    const rawMsg = first?.msg || defaultMsg;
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
    await fetch(`${BASE_URL}/auth/logout`, { method: 'POST', credentials: 'include' });
  } catch (error) {
    console.error('Logout failed:', error);
  } finally {
    if (typeof window !== 'undefined') {
      localStorage.clear();
      sessionStorage.clear();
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
    body: JSON.stringify({ main_file: mainFile ?? null }),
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

export const generateVenueDescription = (venueId: number): Promise<VenueDetailOut> =>
  apiFetch<VenueDetailOut>(`/paper-analysis/venues/${venueId}/generate-description`, { method: 'POST' });

export const acceptOverleafInvite = (inviteUrl: string): Promise<{ accepted: boolean }> =>
  apiFetch('/paper-analysis/accept-invite', {
    method: 'POST',
    body: JSON.stringify({ invite_url: inviteUrl }),
  });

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

export const deleteConversionJob = (jobId: number): Promise<void> =>
  apiFetch<void>(`/paper-analysis/conversions/${jobId}`, { method: 'DELETE' });

export const listConversionJobsForPaper = (paperId: string): Promise<ConversionJobOut[]> =>
  apiFetch<ConversionJobOut[]>(`/paper-analysis/papers/${paperId}/conversions`);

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

export type PaperOut = {
  id: string;
  title: string;
  status: string;
  overleaf_url: string;
  venue_id?: number | null;
  round: number;
  created_at: string;
};

export const setPaperVenue = (paperId: string, venueId: number): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/venue`, {
    method: 'PATCH',
    body: JSON.stringify({ venue_id: venueId }),
  });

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

export type RegisterTemplateRequest = {
  name: string;
  overleaf_input: string;
  invite_url: string;
  is_system?: boolean;
  lab_id?: string;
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
  min_abstract_words?: number;
  max_abstract_words?: number;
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
  accepted_bib_styles?: string[];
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
  accepted_bib_styles: string[];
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
  min_abstract_words?: number;
  max_abstract_words?: number;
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

// ---------- Tags ----------

export type PaperTagOut = {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  is_system: boolean;
};

export const listPaperTags = (): Promise<PaperTagOut[]> =>
  apiFetch<PaperTagOut[]>('/paper-analysis/tags');

export const createPaperTag = (name: string, description?: string): Promise<PaperTagOut> =>
  apiFetch<PaperTagOut>('/paper-analysis/tags', {
    method: 'POST',
    body: JSON.stringify({ name, description: description ?? null }),
  });

export const deletePaperTag = async (tagId: number): Promise<void> => {
  const res = await fetch(`${BASE_URL}/paper-analysis/tags/${tagId}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok && res.status !== 204) {
    const body = await res.json().catch(() => ({}));
    throw new Error(typeof body?.detail === 'string' ? body.detail : `Delete failed (${res.status})`);
  }
};

// ---------- Recommendations ----------

export type TagRecommendationOut = {
  tag_id: number;
  tag_slug: string;
  tag_name: string;
  reason: string;
};

export type TypeRecommendationOut = {
  paper_type: string;
  reason: string;
};

export type VenueRecommendationItem = {
  venue_id: number | null;
  name: string;
  description?: string;
  reason: string;
  has_template: boolean;
  venue_url?: string;
  template_url?: string;
};

export type PaperRecommendationsOut = {
  tag?: TagRecommendationOut;
  paper_type?: TypeRecommendationOut;
  venues: VenueRecommendationItem[];
};

export type PaperParseOut = {
  title?: string | null;
  abstract?: string | null;
  content_snippet: string;
  section_names: string[];
  page_count?: number | null;
  word_count?: number | null;
  abstract_word_count?: number | null;
  issues: string[];
};

export const getRecommendations = (
  paperId: string,
  currentVenueId?: number,
  force = false,
): Promise<PaperRecommendationsOut> =>
  apiFetch<PaperRecommendationsOut>(`/paper-analysis/papers/${paperId}/recommend`, {
    method: 'POST',
    body: JSON.stringify({ current_venue_id: currentVenueId ?? null, force }),
  });

export const getPaperParse = (paperId: string, force = false): Promise<PaperParseOut> =>
  apiFetch<PaperParseOut>(`/paper-analysis/papers/${paperId}/parse${force ? '?force=true' : ''}`, { method: 'POST' });
