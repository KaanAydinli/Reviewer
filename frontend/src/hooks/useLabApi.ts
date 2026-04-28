

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000';

// ── Types ──────────────────────────────────────────────────────────────────

export type UserRole = 'host' | 'attendee';

export interface LabRecord {
  id: string;
  name: string;
  definition: string;
  host_id: string;
  invite_code: string; // only present on LabRecord (host view)
  member_count?: number;
  paper_count?: number;
  created_at: string;
}

export interface LabRecordPublic {
  id: string;
  name: string;
  definition: string;
  host_id: string;
  member_count?: number;
  paper_count?: number;
  created_at: string;
}

export interface LabMember {
  user_id: string;
  name: string;
  email?: string;
  role: 'host' | 'attendee';
  joined_at: string;
  is_me: boolean;
}

export interface MyLabsResponse {
  role: UserRole;
  hosted_lab: LabRecord | null;
  joined_labs: LabRecordPublic[];
  selected_lab_id: string | null;
}

export interface CurrentLabResponse {
  role: UserRole;
  lab: LabRecord | LabRecordPublic;
  members: LabMember[];
  can_manage: boolean;
  member_count: number;
}

export interface InviteCodeResponse {
  invite_code: string;
  invite_link: string;
}

export interface InviteLinkResponse {
  invite_link: string;
  invite_code: string;
}

// ── Helper ─────────────────────────────────────────────────────────────────

async function apiCall<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    cache: 'no-store',
    credentials: 'include', // always send cookies — no X-User-Id headers needed
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { detail?: string }).detail ?? `Request failed: ${res.status}`);
  }

  return res.json() as Promise<T>;
}

// ── API functions ──────────────────────────────────────────────────────────

/** GET /labs/my — returns role + all labs for the current user */
export const fetchMyLabs = (): Promise<MyLabsResponse> =>
  apiCall<MyLabsResponse>('/labs/my');

/** GET /labs/current — returns selected lab + members */
export const fetchCurrentLab = (): Promise<CurrentLabResponse> =>
  apiCall<CurrentLabResponse>('/labs/current');

/** POST /labs/create */
export const createLab = (name: string) => {
  const displayName = typeof window !== 'undefined' ? localStorage.getItem('user:displayName') || undefined : undefined;
  return apiCall<{ lab: LabRecord; selected_lab_id: string }>('/labs/create', {
    method: 'POST',
    body: JSON.stringify({ name, display_name: displayName }),
  });
};

/** POST /labs/join */
export const joinLab = (invite_code: string) => {
  const displayName = typeof window !== 'undefined' ? localStorage.getItem('user:displayName') || undefined : undefined;
  return apiCall<{ lab_id: string; lab_name: string; selected_lab_id: string }>('/labs/join', {
    method: 'POST',
    body: JSON.stringify({ invite_code, display_name: displayName }),
  });
};

/** POST /labs/switch */
export const switchLab = (selected_lab_id: string) =>
  apiCall<{ selected_lab_id: string; lab_name: string }>('/labs/switch', {
    method: 'POST',
    body: JSON.stringify({ selected_lab_id }),
  });

/** POST /labs/leave — leave the currently selected lab */
export const leaveLab = () =>
  apiCall<{ status: string; next_selected_lab_id: string | null }>('/labs/leave', {
    method: 'POST',
  });

/** GET /labs/invite-link — host only */
export const fetchInviteLink = (): Promise<InviteLinkResponse> =>
  apiCall<InviteLinkResponse>('/labs/invite-link');

/** PATCH /labs/settings — partial update (name and/or definition) */
export const updateLabSettings = (fields: { name?: string; definition?: string }) =>
  apiCall<{ lab: LabRecord }>('/labs/settings', {
    method: 'PATCH',
    body: JSON.stringify(fields),
  });

/** POST /labs/settings/remove-member */
export const removeMember = (attendee_user_id: string) =>
  apiCall<{ status: string }>('/labs/settings/remove-member', {
    method: 'POST',
    body: JSON.stringify({ attendee_user_id }),
  });

/** POST /labs/settings/invite-code — regenerate invite code */
export const regenerateInviteCode = (): Promise<InviteCodeResponse> =>
  apiCall<InviteCodeResponse>('/labs/settings/invite-code', { method: 'POST' });
