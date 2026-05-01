const STORAGE_KEY = 'pending_lab_code';

/**
 * Read `lab_code` from the URL hash (`#lab_code=XYZ`) or query (`?lab_code=XYZ`)
 * and persist it in sessionStorage so it survives the signup → onboarding → dashboard hop.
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
      sessionStorage.setItem(STORAGE_KEY, code);
    } catch {
      /* sessionStorage unavailable — ignore */
    }
  }
  return code;
}

export function getPendingLabCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearPendingLabCode(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
