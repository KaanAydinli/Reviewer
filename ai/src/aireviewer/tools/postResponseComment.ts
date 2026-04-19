import type { Page } from "playwright";

export async function postResponseComment(
  page: Page,
  commentIndex: number,
  responseText: string,
): Promise<string> {
  try {
    const commentEntries = page.locator(".review-panel-entry-comment");
    const count = await commentEntries.count();

    if (count === 0) {
      return "Error: No comments found.";
    }

    if (commentIndex < 1 || commentIndex > count) {
      return `Error: Comment index ${commentIndex} is out of range (1-${count}).`;
    }

    const targetComment = commentEntries.nth(commentIndex - 1);
    const replyTextarea = targetComment.locator(
      'textarea.review-panel-comment-input[placeholder="Reply"]',
    );

    if ((await replyTextarea.count()) === 0) {
      return `Error: Could not find reply textarea for comment ${commentIndex}.`;
    }

    await replyTextarea.click({ force: true });
    await page.waitForTimeout(300);

    await replyTextarea.fill(responseText);
    await page.waitForTimeout(300);

    await replyTextarea.click({ force: true });
    await page.waitForTimeout(200);

    await page.keyboard.press("Enter");
    await page.waitForTimeout(1500);

    return `Successfully posted response to comment ${commentIndex}.`;
  } catch (error) {
    return `Error posting response: ${error}`;
  }
}
