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
};

export type ReviewerRequestOut = {
  type: 'decline' | 'reschedule';
  reason: string;
  requested_date?: string;
  status: 'pending' | 'approved' | 'rejected';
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
  type: 'paper_deadline' | 'review_deadline' | 'review_start' | 'conference' | 'meeting' | 'workshop' | 'other' | 'custom';
  color: string;
  paper_id?: string;
  reviewer_id?: string;
  description?: string;
  range_start?: string;
};

export type PaperOut = {
  id: string;
  title: string;
  status: 'draft' | 'waiting' | 'reviewing' | 'review_done' | 'published';
  overleaf_url: string;
  abstract?: string;
  author_ids: string[];
  authors: string[];
  reviewer_count: number;
  reviewers: ReviewerInfo[];
  declined_reviewers: ReviewerInfo[];
  requests?: ReviewerRequestOut[];
  author_submission_request?: AuthorSubmissionRequestOut;
  deadline_date?: string;
  pipeline: PaperPipelineState;
};

export type PaperPipelineStep = {
  id: string;
  label: string;
  kind: 'base' | 'custom';
  enabled: boolean;
  allow_reorder: boolean;
  allow_skip: boolean;
  requires_confirmation_on_repeat: boolean;
};

export type PaperPipelineState = {
  active_branch_id: string;
  branches: PaperPipelineBranch[];
  steps: PaperPipelineStep[];
  current_step_id: string;
  completed_step_ids: string[];
  loop_count: number;
  pending_confirmation_message?: string | null;
};

export type PaperPipelineBranch = {
  id: string;
  name: string;
  venue: string;
  deadline_date?: string;
  based_on_branch_id?: string;
  steps: PaperPipelineStep[];
  current_step_id: string;
  completed_step_ids: string[];
  closed: boolean;
};

export type ReviewerStats = {
  reviewer_id: string;
  name: string;
  avatar: string;
  email: string;
  active_paper_count: number;
  papers: PaperOut[];
};

export type CurrentUser = {
  id: string;
  email: string;
  created_at: string;
  is_debug?: boolean;
  is_admin?: boolean;
};

// ---- Helpers ----

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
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

// ---- Paper endpoints ----

export const getAllPapers = (excludeDrafts = false): Promise<PaperOut[]> =>
  apiFetch<PaperOut[]>(`/papers?exclude_drafts=${excludeDrafts}`);

export type CreatePaperRequest = {
  title: string;
  overleaf_url?: string;
  abstract?: string;
  author_ids?: string[];
  authors?: string[];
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

export const updatePaperStatus = (
  paperId: string,
  status: 'draft' | 'waiting' | 'reviewing' | 'review_done' | 'published',
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });

export const getPaperPipeline = (paperId: string): Promise<PaperPipelineState> =>
  apiFetch<PaperPipelineState>(`/papers/${paperId}/pipeline`);

export const updatePaperPipeline = (
  paperId: string,
  stepOrder: string[],
  branchId?: string,
): Promise<PaperPipelineState> =>
  apiFetch<PaperPipelineState>(`/papers/${paperId}/pipeline`, {
    method: 'PATCH',
    body: JSON.stringify({ step_order: stepOrder, branch_id: branchId }),
  });

export const markPipelineStep = (
  paperId: string,
  payload: {
    branch_id?: string;
    step_id: string;
    action: 'complete' | 'skip';
    confirm_repeat?: boolean;
    confirm_skip?: boolean;
  },
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/pipeline/mark`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const createVenueBranch = (
  paperId: string,
  payload: { venue: string; deadline_date?: string; branch_name?: string },
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/pipeline/branches`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const switchPipelineBranch = (
  paperId: string,
  branchId: string,
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/pipeline/branches/switch`, {
    method: 'POST',
    body: JSON.stringify({ branch_id: branchId }),
  });

export const renamePipelineBranch = (
  paperId: string,
  branchId: string,
  branchName: string,
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/pipeline/branches/${branchId}`, {
    method: 'PATCH',
    body: JSON.stringify({ branch_name: branchName }),
  });

export const closePipelineBranch = (
  paperId: string,
  branchId: string,
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/pipeline/branches/${branchId}/close`, {
    method: 'POST',
    body: JSON.stringify({ confirm: true }),
  });

export const assignReviewer = (paperId: string, reviewerId: string, deadlineDate: string): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/reviewers`, {
    method: 'POST',
    body: JSON.stringify({ reviewer_id: reviewerId, deadline_date: deadlineDate }),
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
  requestedDate?: string
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/reviewers/${reviewerId}/requests`, {
    method: 'POST',
    body: JSON.stringify({ type, reason, requested_date: requestedDate }),
  });

export const resolveReviewerRequest = (
  paperId: string,
  reviewerId: string,
  accept: boolean
): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/reviewers/${reviewerId}/requests/resolve`, {
    method: 'POST',
    body: JSON.stringify({ accept }),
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

export const markNotificationRead = (notificationId: string): Promise<{ id: string; is_read: boolean }> =>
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

export async function getCurrentUser(): Promise<CurrentUser | null> {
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
  }
}

// ---- Calendar ----

export async function getCalendarEvents(reviewerId?: string, userName?: string): Promise<CalendarEvent[]> {
  const query = new URLSearchParams();
  if (reviewerId) query.set('reviewer_id', reviewerId);
  if (userName) query.set('user_name', userName);
  const params = query.toString() ? `?${query.toString()}` : '';
  const res = await fetch(`${BASE_URL}/calendar${params}`);
  if (!res.ok) throw new Error('Failed to fetch calendar events');
  return res.json();
}

export async function createCalendarEvent(body: {
  title: string;
  date: string;
  type?: 'paper_deadline' | 'review_deadline' | 'review_start' | 'conference' | 'meeting' | 'workshop' | 'other' | 'custom';
  color?: string;
  paper_id?: string;
  reviewer_id?: string;
  description?: string;
  range_start?: string;
}): Promise<CalendarEvent> {
  const res = await fetch(`${BASE_URL}/calendar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('Failed to create calendar event');
  return res.json();
}

export async function deleteCalendarEvent(eventId: string): Promise<void> {
  const res = await fetch(`${BASE_URL}/calendar/${eventId}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete calendar event');
}

export async function updateCalendarEventDate(eventId: string, date: string): Promise<CalendarEvent> {
  const res = await fetch(`${BASE_URL}/calendar/${eventId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ date }),
  });
  if (!res.ok) throw new Error('Failed to update calendar event date');
  return res.json();
}
