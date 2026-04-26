import type { Page } from "playwright";

export async function readComments(page: Page): Promise<string> {
  try {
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

    if (count === 0) {
      return "No comments found.";
    }

    interface CommentThread {
      lineNumber: number;
      mainComment: {
        text: string;
        author: string;
        time: string;
      };
      replies: Array<{
        text: string;
        author: string;
        time: string;
      }>;
    }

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
        lineNumber: lineNum,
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

    commentThreads.sort((a, b) => a.lineNumber - b.lineNumber);

    const formattedComments = commentThreads
      .map((thread, idx) => {
        let output =
          `Comment ${idx + 1}:\n` +
          `  Line: ${thread.lineNumber}\n` +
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

    return `Found ${commentThreads.length} comment thread(s):\n\n${formattedComments}`;
  } catch (error) {
    return `Error reading comments: ${error}`;
  }
}
