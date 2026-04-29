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

export const listTemplates = (): Promise<TemplateOut[]> =>
  apiFetch<TemplateOut[]>('/paper-analysis/templates');

export const createTemplate = (body: CreateTemplateRequest): Promise<TemplateOut> =>
  apiFetch<TemplateOut>('/paper-analysis/templates', {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const extractTemplate = (templateId: number): Promise<TemplateExtractOut> =>
  apiFetch<TemplateExtractOut>(`/paper-analysis/templates/${templateId}/extract`, {
    method: 'POST',
  });

export const listVenues = (): Promise<VenueOut[]> =>
  apiFetch<VenueOut[]>('/paper-analysis/venues');

export const getVenue = (id: number): Promise<VenueDetailOut> =>
  apiFetch<VenueDetailOut>(`/paper-analysis/venues/${id}`);

export const createVenue = (body: CreateVenueRequest): Promise<VenueDetailOut> =>
  apiFetch<VenueDetailOut>('/paper-analysis/venues', {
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
  format_spec_id?: number;
  reference_spec_id?: number;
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

export type CreateVenueRequest = {
  name: string;
  slug: string;
  description?: string;
  format_spec: {
    required_document_class?: string;
    required_packages?: string[];
    forbidden_packages?: string[];
    max_pages?: number;
    max_words?: number;
    word_count_target?: string;
    required_sections?: string[];
  };
  reference_spec: {
    citation_ordering?: string;
    verify_via_crossref?: boolean;
    accepted_style_ids?: number[];
    description?: string;
  };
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
  is_system: boolean;
  created_by?: number;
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
