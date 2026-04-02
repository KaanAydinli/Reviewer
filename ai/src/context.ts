import { type BrowserContext, type Page } from "playwright";

export let activePage: Page | null = null;
export let activeContext: BrowserContext | null = null;

export function initializeBrowser(page: Page, context: BrowserContext): void {
  activePage = page;
  activeContext = context;
}
