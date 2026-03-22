const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';

// ---- Types ----

export type ReviewerInfo = {
  id: string;
  name: string;
  avatar: string;
  email: string;
};

export type PaperOut = {
  id: string;
  title: string;
  status: 'draft' | 'waiting' | 'reviewing' | 'review_done' | 'published';
  overleaf_url: string;
  abstract?: string;
  authors: string[];
  reviewer_count: number;
  reviewers: ReviewerInfo[];
};

export type ReviewerStats = {
  reviewer_id: string;
  name: string;
  avatar: string;
  email: string;
  active_paper_count: number;
  papers: PaperOut[];
};

// ---- Helpers ----

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(error?.detail ?? 'API error');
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

export const updatePaperStatus = (paperId: string, status: 'draft' | 'waiting' | 'reviewing' | 'review_done' | 'published'): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });

export const assignReviewer = (paperId: string, reviewerId: string): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/reviewers`, {
    method: 'POST',
    body: JSON.stringify({ reviewer_id: reviewerId }),
  });

export const unassignReviewer = (paperId: string, reviewerId: string): Promise<PaperOut> =>
  apiFetch<PaperOut>(`/papers/${paperId}/reviewers/${reviewerId}`, {
    method: 'DELETE',
  });

// ---- Reviewer endpoints ----

export const getReviewerStats = (reviewerId: string): Promise<ReviewerStats> =>
  apiFetch<ReviewerStats>(`/reviewers/${reviewerId}/stats`);
