import { type BrowserContext, type Page } from "playwright";

export let activePage: Page | null = null;
export let activeContext: BrowserContext | null = null;

export function initializeBrowser(page: Page, context: BrowserContext): void {
  activePage = page;
  activeContext = context;
}

export async function cleanupBrowser(): Promise<void> {
  const context = activeContext;
  const browser = context?.browser();

  activePage = null;
  activeContext = null;

  try {
    if (context) {
      await context.close();
    }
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
