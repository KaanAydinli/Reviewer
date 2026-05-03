import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { timingSafeEqual } from "node:crypto";
import * as dotenv from "dotenv";
import { runAIReview } from "./index.js";
import { setupBrowser } from "./browser.js";
import { goToProject } from "./aireviewer/tools/goToProject.js";
import { postCommentOnRange } from "./aireviewer/tools/postCommentOnRange.js";
import { readPaper } from "./aireviewer/tools/readPaper.js";
import {
  extractAuthorsFromOverleaf,
  getFullDocText,
  parseAuthorsFromLatex,
} from "./extractAuthors.js";
import { parseTitleFromLatex } from "./extractTitle.js";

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
  fileName?: unknown;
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

  if (requestPath === "/api/authors/extract" && requestMethod === "POST") {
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
      const authors = await extractAuthorsFromOverleaf(projectNameOrLink);
      sendJson(res, 200, { authors });
    } catch (error) {
      sendJson(res, 500, {
        error: "Unexpected error while extracting authors",
        details: String(error),
      });
    }
    return;
  }

  if (requestPath === "/api/scrape/paper-text" && requestMethod === "POST") {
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
        const paperText = await readPaper(page);
        if (paperText.startsWith("Error")) {
          sendJson(res, 500, { error: paperText });
          return;
        }
        sendJson(res, 200, { paperText });
      } finally {
        await context.close();
      }
    } catch (error) {
      sendJson(res, 500, {
        error: "Unexpected error while reading paper",
        details: String(error),
      });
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
        const text = await getFullDocText(page);
        const title = parseTitleFromLatex(text);
        const authors = parseAuthorsFromLatex(text);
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

  if (requestPath === "/api/project/accept-invite" && requestMethod === "POST") {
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

    const projectUrl = getStringValue(payload.projectUrl);
    if (!projectUrl) {
      sendJson(res, 400, { error: "projectUrl is required" });
      return;
    }

    try {
      const { page, context } = await setupBrowser();
      try {
        const result = await goToProject(page, projectUrl);
        if (result.startsWith("Error")) {
          sendJson(res, 502, { error: result });
          return;
        }
        sendJson(res, 200, { message: result });
      } finally {
        await context.close();
      }
    } catch (error) {
      sendJson(res, 500, { error: "Unexpected error", details: String(error) });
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

    const fileName = getStringValue(payload.fileName);

    console.log(
      `Received review request for project: ${projectNameOrLink}` +
        (fileName ? ` (file: ${fileName})` : ""),
    );

    const result = await runAIReview(projectNameOrLink, fileName);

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
