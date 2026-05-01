import { type BrowserContext, type Page } from "playwright";

export interface BrowserSession {
  page: Page;
  context: BrowserContext;
}

export function initializeBrowser(page: Page, context: BrowserContext): BrowserSession {
  return { page, context };
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T | undefined> {
  let timeout: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<undefined>((resolve) => {
        timeout = setTimeout(() => {
          console.warn(`[cleanupBrowser] Timed out while closing ${label}; continuing.`);
          resolve(undefined);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

export async function cleanupBrowser(session: BrowserSession): Promise<void> {
  const browser = session.context.browser();

  try {
    await withTimeout(session.context.close(), 5000, "browser context");
  } catch {
    // Best-effort cleanup; browser close below still runs.
  }

  try {
    if (browser && browser.isConnected()) {
      await withTimeout(browser.close(), 5000, "browser");
    }
  } catch {
    // Best-effort cleanup; avoid masking review errors.
  }
}
