import { type BrowserContext, type Page } from "playwright";

export interface BrowserSession {
  page: Page;
  context: BrowserContext;
}

export function initializeBrowser(page: Page, context: BrowserContext): BrowserSession {
  return { page, context };
}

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
