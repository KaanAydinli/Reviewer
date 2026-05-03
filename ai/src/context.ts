import { type BrowserContext, type Page } from "playwright";

// ---------- Types ----------

export interface BrowserSession {
  page: Page;
  context: BrowserContext;
}

// ---------- Lifecycle ----------

export function initializeBrowser(page: Page, context: BrowserContext): BrowserSession {
  return { page, context };
}

/**
 * Tear down a browser session. Closes context first, then the underlying browser.
 * Both steps are best-effort so a single failure cannot mask the original review error.
 */
export async function cleanupBrowser(session: BrowserSession): Promise<void> {
  const browser = session.context.browser();

  try {
    await session.context.close();
  } catch {
    // Best-effort cleanup; browser close below still runs.
  }

  try {
    if (browser && browser.isConnected()) {
      await browser.close();
    }
  } catch {
    // Best-effort cleanup; avoid masking review errors.
  }
}
