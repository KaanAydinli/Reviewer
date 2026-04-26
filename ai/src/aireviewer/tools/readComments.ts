import type { Page } from "playwright";

export interface CommentEntry {
  text: string;
  author: string;
  time: string;
}

export interface LineContext {
  previousLineNumber: number | null;
  previousLineText: string | null;
  currentLineNumber: number;
  currentLineText: string;
  nextLineNumber: number | null;
  nextLineText: string | null;
}

export interface CommentThread {
  domIndex: number;
  lineNumber: number;
  lineContext: LineContext;
  mainComment: CommentEntry;
  replies: CommentEntry[];
}

export const AI_REVIEWER_AUTHOR = "AI Reviewer";

export async function readCommentThreads(page: Page): Promise<CommentThread[]> {
  await page
    .locator('[data-testid="review-panel"]')
    .first()
    .waitFor({ timeout: 10000 });

  await page
    .locator(".review-panel-entry-comment")
    .first()
    .waitFor({ timeout: 5000 })
    .catch(() => {});

  const lines = await page.locator(".cm-line").allTextContents();

  let currentPos = 0;
  const positionToLine: { [key: number]: number } = {};

  for (let i = 0; i < lines.length; i++) {
    const lineLength = lines[i].length;
    for (let j = 0; j <= lineLength; j++) {
      positionToLine[currentPos + j] = i + 1;
    }
    currentPos += lineLength + 1;
  }

  const commentEntries = page.locator(".review-panel-entry-comment");
  const count = await commentEntries.count();

  const commentThreads: CommentThread[] = [];

  for (let i = 0; i < count; i++) {
    const entry = commentEntries.nth(i);
    const dataPos = await entry.getAttribute("data-pos");

    const commentWrappers = entry.locator(".review-panel-comment-wrapper");
    const wrapperCount = await commentWrappers.count();

    if (wrapperCount === 0 || !dataPos) continue;

    const pos = parseInt(dataPos, 10);
    const lineNum = positionToLine[pos] || 0;

    const mainWrapper = commentWrappers.nth(0);
    const mainBody = mainWrapper
      .locator(".review-panel-comment-body")
      .first();
    const mainText = await mainBody.textContent();
    const mainAuthor = await mainWrapper
      .locator(".review-panel-entry-user")
      .first()
      .textContent();
    const mainTime = await mainWrapper
      .locator(".review-panel-entry-time")
      .first()
      .textContent();

    const thread: CommentThread = {
      domIndex: i + 1,
      lineNumber: lineNum,
      lineContext: buildLineContext(lines, lineNum),
      mainComment: {
        text: mainText?.trim() || "",
        author: mainAuthor?.trim() || "Unknown",
        time: mainTime?.trim() || "",
      },
      replies: [],
    };

    for (let j = 1; j < wrapperCount; j++) {
      const replyWrapper = commentWrappers.nth(j);
      const replyBody = replyWrapper
        .locator(".review-panel-comment-body")
        .first();
      const replyText = await replyBody.textContent();
      const replyAuthor = await replyWrapper
        .locator(".review-panel-entry-user")
        .first()
        .textContent();
      const replyTime = await replyWrapper
        .locator(".review-panel-entry-time")
        .first()
        .textContent();

      thread.replies.push({
        text: replyText?.trim() || "",
        author: replyAuthor?.trim() || "Unknown",
        time: replyTime?.trim() || "",
      });
    }

    commentThreads.push(thread);
  }

  return commentThreads;
}

function buildLineContext(lines: string[], lineNumber: number): LineContext {
  const idx = lineNumber - 1;
  const hasPrev = idx - 1 >= 0;
  const hasNext = idx + 1 < lines.length;
  const inRange = idx >= 0 && idx < lines.length;

  return {
    previousLineNumber: hasPrev ? lineNumber - 1 : null,
    previousLineText: hasPrev ? lines[idx - 1] : null,
    currentLineNumber: lineNumber,
    currentLineText: inRange ? lines[idx] : "",
    nextLineNumber: hasNext ? lineNumber + 1 : null,
    nextLineText: hasNext ? lines[idx + 1] : null,
  };
}

function formatLineContext(context: LineContext): string {
  const prev =
    context.previousLineText === null
      ? `    Line ${context.currentLineNumber - 1}: (start of document — no previous line)`
      : `    Line ${context.previousLineNumber}: ${JSON.stringify(context.previousLineText)}`;
  const current = `  > Line ${context.currentLineNumber} (anchor): ${JSON.stringify(context.currentLineText)}`;
  const next =
    context.nextLineText === null
      ? `    Line ${context.currentLineNumber + 1}: (end of document — no next line)`
      : `    Line ${context.nextLineNumber}: ${JSON.stringify(context.nextLineText)}`;

  return [prev, current, next].join("\n");
}

export function formatCommentThreads(threads: CommentThread[]): string {
  if (threads.length === 0) {
    return "No comments found.";
  }

  const formatted = threads
    .map((thread) => {
      let output =
        `Comment ${thread.domIndex}:\n` +
        `  Line: ${thread.lineNumber}\n` +
        `  Anchor context (the comment is anchored to the line marked with '>'):\n` +
        formatLineContext(thread.lineContext) +
        `\n` +
        `  Text: ${thread.mainComment.text}\n` +
        `  Author: ${thread.mainComment.author}\n` +
        `  Time: ${thread.mainComment.time}`;

      if (thread.replies.length > 0) {
        output += `\n  Replies (${thread.replies.length}):`;
        thread.replies.forEach((reply, replyIdx) => {
          output +=
            `\n    Reply ${replyIdx + 1}:\n` +
            `      Text: ${reply.text}\n` +
            `      Author: ${reply.author}\n` +
            `      Time: ${reply.time}`;
        });
      }

      return output;
    })
    .join("\n\n");

  return `Found ${threads.length} comment thread(s):\n\n${formatted}`;
}

export function filterOutAiReviewer(threads: CommentThread[]): CommentThread[] {
  return threads.filter(
    (thread) => thread.mainComment.author !== AI_REVIEWER_AUTHOR,
  );
}

export async function readComments(page: Page): Promise<string> {
  try {
    const threads = await readCommentThreads(page);
    return formatCommentThreads(threads);
  } catch (error) {
    return `Error reading comments: ${error}`;
  }
}
