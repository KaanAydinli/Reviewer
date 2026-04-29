import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { timingSafeEqual } from "node:crypto";
import * as dotenv from "dotenv";
import { runAIReview } from "./index.js";
import { setupBrowser } from "./browser.js";
import { goToProject } from "./aireviewer/tools/goToProject.js";
import { postCommentOnRange } from "./aireviewer/tools/postCommentOnRange.js";

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH ?? ".env" });

const PORT = Number.parseInt(process.env.PORT ?? "2500", 10);
const HOST = process.env.HOST?.trim() || "127.0.0.1";
const MAX_BODY_SIZE_BYTES = 1_000_000;
const HANDSHAKE_SECRET_RAW =
  process.env.PLAYWRIGHT_HANDSHAKE_SECRET?.trim() ??
  process.env.HANDSHAKE_SECRET?.trim();
const HANDSHAKE_HEADER =
  process.env.PLAYWRIGHT_HANDSHAKE_HEADER?.trim().toLowerCase() ??
  "x-playwright-handshake";

let reviewInProgress = false;

if (!HANDSHAKE_SECRET_RAW) {
  throw new Error(
    "PLAYWRIGHT_HANDSHAKE_SECRET (or HANDSHAKE_SECRET) must be set in .env",
  );
}

if (!HANDSHAKE_HEADER) {
  throw new Error("PLAYWRIGHT_HANDSHAKE_HEADER cannot be empty");
}

const HANDSHAKE_SECRET = HANDSHAKE_SECRET_RAW;

interface ReviewRequestBody {
  projectNameOrLink?: unknown;
  projectName?: unknown;
}

function setJsonHeaders(res: ServerResponse, statusCode: number): void {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
  });
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  setJsonHeaders(res, statusCode);
  res.end(JSON.stringify(payload));
}

function getHeaderValue(req: IncomingMessage, headerName: string): string | undefined {
  const rawHeader = req.headers[headerName];

  if (typeof rawHeader === "string") {
    return rawHeader;
  }

  if (Array.isArray(rawHeader) && rawHeader.length > 0) {
    return rawHeader[0];
  }

  return undefined;
}

function hasValidHandshake(req: IncomingMessage): boolean {
  const providedSecret = getHeaderValue(req, HANDSHAKE_HEADER);
  if (!providedSecret) {
    return false;
  }

  const expected = Buffer.from(HANDSHAKE_SECRET, "utf-8");
  const provided = Buffer.from(providedSecret, "utf-8");

  if (expected.length !== provided.length) {
    return false;
  }

  return timingSafeEqual(expected, provided);
}

async function readJsonBody(req: IncomingMessage): Promise<ReviewRequestBody> {
  const chunks: Buffer[] = [];
  let totalSize = 0;

  for await (const chunk of req) {
    const bufferChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalSize += bufferChunk.length;

    if (totalSize > MAX_BODY_SIZE_BYTES) {
      throw new Error("Request body too large");
    }

    chunks.push(bufferChunk);
  }

  if (chunks.length === 0) {
    return {};
  }

  const rawBody = Buffer.concat(chunks).toString("utf-8").trim();
  if (!rawBody) {
    return {};
  }

  const parsed = JSON.parse(rawBody) as unknown;

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("JSON body must be an object");
  }

  return parsed as ReviewRequestBody;
}

function getStringValue(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

const server = createServer(async (req, res) => {
  const requestPath = req.url ?? "";
  const requestMethod = req.method ?? "";

  // CORS for health checks from browser
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");

  if (requestMethod === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (requestPath === "/health" && requestMethod === "GET") {
    sendJson(res, 200, { status: "ok" });
    return;
  }

  if (requestPath === "/api/comments/post-range" && requestMethod === "POST") {
    if (!hasValidHandshake(req)) {
      sendJson(res, 401, { error: "Unauthorized" });
      return;
    }

    let payload: Record<string, unknown>;
    try {
      payload = await readJsonBody(req) as Record<string, unknown>;
    } catch (error) {
      sendJson(res, 400, { error: "Invalid JSON body", details: String(error) });
      return;
    }

    const projectNameOrLink = getStringValue(payload.projectNameOrLink);
    const startLine = Number(payload.startLine);
    const endLine = Number(payload.endLine);
    const commentText = getStringValue(payload.commentText);

    if (!projectNameOrLink || !commentText || isNaN(startLine) || isNaN(endLine)) {
      sendJson(res, 400, { error: "projectNameOrLink, startLine, endLine, and commentText are required" });
      return;
    }

    try {
      const { page, context } = await setupBrowser();
      try {
        const navResult = await goToProject(page, projectNameOrLink);
        if (navResult.startsWith("Error")) {
          sendJson(res, 500, { error: navResult });
          return;
        }
        const result = await postCommentOnRange(page, startLine, endLine, commentText);
        sendJson(res, 200, { result });
      } finally {
        await context.close();
      }
    } catch (error) {
      sendJson(res, 500, { error: "Unexpected error", details: String(error) });
    }
    return;
  }

  if (requestPath === "/api/scrape/overleaf" && requestMethod === "POST") {
    if (!hasValidHandshake(req)) {
      sendJson(res, 401, { error: "Unauthorized" });
      return;
    }

    let payload: ReviewRequestBody;
    try {
      payload = await readJsonBody(req);
    } catch (error) {
      sendJson(res, 400, { error: "Invalid JSON body", details: String(error) });
      return;
    }

    const projectNameOrLink =
      getStringValue(payload.projectNameOrLink) ?? getStringValue(payload.projectName);

    if (!projectNameOrLink) {
      sendJson(res, 400, { error: "projectNameOrLink is required" });
      return;
    }

    try {
      const { page, context } = await setupBrowser();
      try {
        const navResult = await goToProject(page, projectNameOrLink);
        if (typeof navResult === "string" && navResult.startsWith("Error")) {
          sendJson(res, 500, { error: navResult });
          return;
        }

        const tex = await page.evaluate(() => {
          const editor = document.querySelector(".cm-content");
          return editor ? (editor as HTMLElement).innerText : "";
        });

        // Brace-balanced match for \cmd{ ... } — handles nested braces that a
        // plain `[^}]*` regex can't.
        const matchBalanced = (source: string, command: string): string | null => {
          const opener = source.search(new RegExp(`\\\\${command}\\s*\\{`));
          if (opener === -1) return null;
          const start = source.indexOf("{", opener) + 1;
          let depth = 1;
          for (let i = start; i < source.length; i++) {
            const ch = source[i];
            if (ch === "{") depth++;
            else if (ch === "}") {
              depth--;
              if (depth === 0) return source.slice(start, i);
            }
          }
          return null;
        };

        // Normalise a name fragment: drop \textit{..}, emails, math, residual
        // braces, and collapse whitespace. Mirrors paper_analysis cleanup.
        const cleanName = (input: string): string =>
          input
            .replace(/\\thanks\s*\{[\s\S]*?\}/g, "")
            .replace(/\\textit\s*\{[\s\S]*?\}/g, "")
            .replace(/\\IEEEauthorblockA\s*\{[\s\S]*?\}/g, "")
            .replace(/\\institute\s*\{[\s\S]*?\}/g, "")
            .replace(/\\affiliation\s*\{[\s\S]*?\}/g, "")
            .replace(/\\email\s*\{[\s\S]*?\}/g, "")
            .replace(/\\href\s*\{[^}]*\}\s*\{[^}]*\}/g, "")
            .replace(/\\url\s*\{[^}]*\}/g, "")
            .replace(/\$[^$]+\$/g, "")
            // Strip emails (anything resembling user@domain)
            .replace(/\S+@\S+/g, "")
            // Strip remaining \command{...} pairs
            .replace(/\\[a-zA-Z]+\*?\s*\{[^}]*\}/g, "")
            // Strip remaining \command (no args)
            .replace(/\\[a-zA-Z]+\*?/g, "")
            // Strip footnote numbers and bracket marks
            .replace(/\^\{[^}]*\}/g, "")
            .replace(/[\^\{\}]/g, "")
            // Drop anything in (parens) — usually footnote refs
            .replace(/\([^)]*\)/g, "")
            .replace(/\s+/g, " ")
            .trim()
            // Trim trailing punctuation/symbols
            .replace(/^[,;:\-–—\.]+|[,;:\-–—\.]+$/g, "")
            .trim();

        const title = cleanName(matchBalanced(tex, "title") ?? "");

        const authorBlock = matchBalanced(tex, "author") ?? "";

        // Split first by \and (true author separator), then by \\ (line break
        // inside an author entry — typically separates name from affiliation).
        // Take only the first non-empty line of each \and-segment as the name.
        const authors: string[] = [];
        const seen = new Set<string>();
        for (const segment of authorBlock.split(/\\and\b/)) {
          // Within a segment: lines (split on \\) — first line is the name.
          const firstLine = segment.split(/\\\\/)[0] ?? "";
          const name = cleanName(firstLine);
          if (!name) continue;
          // A real author name has at least 2 chars and 1 space (first + last).
          if (name.length < 2) continue;
          const key = name.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          authors.push(name);
        }

        // Fallback: if \and wasn't used, try splitting the whole block by \\.
        if (authors.length === 0 && authorBlock.trim()) {
          for (const line of authorBlock.split(/\\\\/)) {
            const name = cleanName(line);
            if (!name || name.length < 2) continue;
            // Reject lines that look like affiliations / emails — heuristic:
            // contains common affiliation words or numbers.
            if (/\b(University|Institute|Department|Lab|Laboratory|Inc|Corp|Center|School|@)\b/i.test(line)) continue;
            const key = name.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            authors.push(name);
            if (authors.length >= 20) break;
          }
        }

        sendJson(res, 200, { title, authors });
      } finally {
        await context.close();
      }
    } catch (error) {
      sendJson(res, 500, {
        error: "Unexpected error while scraping Overleaf",
        details: String(error),
      });
    }
    return;
  }

  if (requestPath !== "/api/review/run" || requestMethod !== "POST") {
    sendJson(res, 404, { error: "Not found" });
    return;
  }

  if (!hasValidHandshake(req)) {
    sendJson(res, 401, { error: "Unauthorized" });
    return;
  }

  if (reviewInProgress) {
    sendJson(res, 409, {
      error: "A review is already running. Please try again after it finishes.",
    });
    return;
  }

  reviewInProgress = true;

  try {
    let payload: ReviewRequestBody;
    try {
      payload = await readJsonBody(req);
    } catch (error) {
      sendJson(res, 400, {
        error: "Invalid JSON body",
        details: String(error),
      });
      return;
    }

    const projectNameOrLink =
      getStringValue(payload.projectNameOrLink) ?? getStringValue(payload.projectName);

    if (!projectNameOrLink) {
      sendJson(res, 400, {
        error: "projectNameOrLink is required",
      });
      return;
    }

    console.log(`Received review request for project: ${projectNameOrLink}`);

    const result = await runAIReview(projectNameOrLink);

    if (!result.success) {
      sendJson(res, 500, result);
      return;
    }

    sendJson(res, 200, result);
  } catch (error) {
    sendJson(res, 500, {
      error: "Unexpected error while running AI review",
      details: String(error),
    });
  } finally {
    reviewInProgress = false;
  }
});

server.listen(PORT, HOST, () => {
  console.log(`AI review server is listening on http://${HOST}:${PORT}`);
});
