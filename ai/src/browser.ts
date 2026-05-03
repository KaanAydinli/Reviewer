import { execFileSync } from "node:child_process";
import * as fs from "fs";
import * as path from "path";
import { initializeBrowser, type BrowserSession } from "./context.js";
import { config } from "./config.js";

// Module-scoped guard to prevent infinite install loops if Playwright launch keeps failing.
let attemptedBrowserInstall = false;

// ---------- Public API ----------

/**
 * Launch a Playwright Chromium session pre-loaded with an Overleaf storage state.
 * Resolves the session from env first (OVERLEAF_SESSION_JSON), then falls back to a file.
 */
export async function setupBrowser(sessionFile?: string): Promise<BrowserSession> {
  // Co-locate downloaded browsers under the project to avoid polluting the user's home cache.
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.resolve(process.cwd(), ".playwright-browsers");

  const { chromium } = await import("playwright");

  const isHeadless = process.env.HEADLESS !== "false";

  // Env-provided session wins over the file-based one for ephemeral / containerized runs.
  const sessionFromEnv = resolveSessionFromEnv();
  const sessionPath = sessionFromEnv ? undefined : resolveSessionPath(sessionFile);

  const launchOptions = {
    headless: isHeadless,
    args: isHeadless
      ? [
          // Headless flags tuned for restricted Linux/CI environments (no /dev/shm, no sandbox).
          "--disable-gpu",
          "--disable-dev-shm-usage",
          "--disable-setuid-sandbox",
          "--no-sandbox",
        ]
      : [],
  };

  let browser;
  try {
    browser = await chromium.launch(launchOptions);
  } catch (error) {
    // Auto-install Chromium once if it's missing, then retry; rethrow anything else.
    if (!isMissingPlaywrightBrowserError(error) || attemptedBrowserInstall) {
      throw error;
    }

    attemptedBrowserInstall = true;
    installPlaywrightChromium();
    browser = await chromium.launch(launchOptions);
  }

  const context = await browser.newContext({
    storageState: sessionFromEnv ?? sessionPath,
    viewport: { width: 1280, height: 800 },
  });

  const page = await context.newPage();
  return initializeBrowser(page, context);
}

// ---------- Browser install fallback ----------

function isMissingPlaywrightBrowserError(error: unknown): boolean {
  // Heuristic: Playwright surfaces these phrases when the binary is absent.
  const message = error instanceof Error ? error.message : String(error);

  return (
    message.includes("Executable doesn't exist") ||
    message.includes("playwright install")
  );
}

function installPlaywrightChromium(): void {
  const npxCommand = process.platform === "win32" ? "npx.cmd" : "npx";

  execFileSync(npxCommand, ["playwright", "install", "chromium"], {
    env: {
      ...process.env,
      // "0" tells Playwright to use its default per-user cache when no path is set.
      PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH ?? "0",
    },
    stdio: "inherit",
  });
}

// ---------- Session resolution ----------

function resolveSessionFromEnv() {
  const raw = process.env.OVERLEAF_SESSION_JSON;
  if (!raw || !raw.trim()) {
    return undefined;
  }

  try {
    return JSON.parse(raw);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`OVERLEAF_SESSION_JSON is not valid JSON: ${message}`);
  }
}

/**
 * Resolve a session storage-state file. When sessionFile is given, try it as both
 * an absolute/relative path and a name within sessionsDir. Otherwise, pick the
 * first .json in sessionsDir as a default.
 */
function resolveSessionPath(sessionFile?: string): string | undefined {
  if (sessionFile) {
    const directPath = path.resolve(sessionFile);
    if (fs.existsSync(directPath)) {
      return directPath;
    }

    // Fallback: treat the argument as a basename inside the configured sessions dir.
    const sessionsDirPath = path.join(config.sessionsDir, sessionFile);
    if (fs.existsSync(sessionsDirPath)) {
      return sessionsDirPath;
    }

    throw new Error(
      `Session file not found: ${sessionFile}. Checked ${directPath} and ${sessionsDirPath}.`,
    );
  }

  if (!fs.existsSync(config.sessionsDir)) {
    throw new Error(
      `No session file found. Sessions directory does not exist: ${config.sessionsDir}.`,
    );
  }

  // Default behavior: any .json in sessionsDir is acceptable as a storage state.
  const firstJson = fs
    .readdirSync(config.sessionsDir)
    .find((file) => file.endsWith(".json"));

  if (!firstJson) {
    throw new Error(
      `No session file found in ${config.sessionsDir}. Add a .json storage state file or pass sessionFile.`,
    );
  }

  return path.join(config.sessionsDir, firstJson);
}
