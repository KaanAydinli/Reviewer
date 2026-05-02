const STORAGE_KEY = 'pending_lab_code';

/**
 * Read `lab_code` from the URL hash (`#lab_code=XYZ`) or query (`?lab_code=XYZ`)
 * and persist it in localStorage so it survives signup → email confirmation
 * (which often opens a new tab and would lose sessionStorage) → dashboard.
 */
export function captureLabCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;

  let code: string | null = null;

  const hash = window.location.hash.replace(/^#/, '');
  if (hash) {
    code = new URLSearchParams(hash).get('lab_code');
  }
  if (!code) {
    code = new URLSearchParams(window.location.search).get('lab_code');
  }

  if (code) {
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      /* localStorage unavailable — ignore */
    }
  }
  return code;
}

export function getPendingLabCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const fromLocal = localStorage.getItem(STORAGE_KEY);
    if (fromLocal) return fromLocal;
    // Backward-compat: pick up codes captured before the localStorage switch.
    const fromSession = sessionStorage.getItem(STORAGE_KEY);
    if (fromSession) {
      try { localStorage.setItem(STORAGE_KEY, fromSession); } catch { /* ignore */ }
      return fromSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearPendingLabCode(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
