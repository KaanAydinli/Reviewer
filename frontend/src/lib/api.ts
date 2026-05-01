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

// ---- Helpers ----

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    ...options,
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: res.statusText }));
    let errorMsg = 'API error';
    if (typeof error?.detail === 'string') {
      errorMsg = error.detail;
    } else if (Array.isArray(error?.detail) && error.detail.length > 0) {
      errorMsg = error.detail[0]?.msg || 'Validation error';
    } else if (error?.detail) {
      errorMsg = JSON.stringify(error.detail);
    }
    throw new Error(errorMsg);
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

export const deleteTemplate = (templateId: number): Promise<void> =>
  apiFetch<void>(`/paper-analysis/templates/${templateId}`, { method: 'DELETE' });

export type TemplateCopyRequest = { name: string; main_file?: string; lab_id?: string };

export const copyTemplate = (templateId: number, body: TemplateCopyRequest): Promise<TemplateExtractOut> =>
  apiFetch<TemplateExtractOut>(`/paper-analysis/templates/${templateId}/copy`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const listVenues = (labId?: string): Promise<VenueOut[]> =>
  apiFetch<VenueOut[]>(`/paper-analysis/venues${labId ? `?lab_id=${labId}` : ''}`);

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

export const deleteVenue = (venueId: number): Promise<void> =>
  apiFetch<void>(`/paper-analysis/venues/${venueId}`, { method: 'DELETE' });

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

export type CreateVenueRequest = {
  name: string;
  slug: string;
  description?: string;
  lab_id?: string;
  format_spec: VenueSpecIn;
  reference_spec: VenueRefSpecIn;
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
