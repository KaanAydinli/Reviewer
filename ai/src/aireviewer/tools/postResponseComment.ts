import { activePage } from "../../context";

export async function postResponseComment(
  commentIndex: number,
  responseText: string,
): Promise<string> {
  if (!activePage) return "Error: Browser not initialized.";
  try {
    const commentEntries = activePage.locator(".review-panel-entry-comment");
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
    await activePage.waitForTimeout(300);

    await replyTextarea.fill(responseText);
    await activePage.waitForTimeout(300);

    await replyTextarea.click({ force: true });
    await activePage.waitForTimeout(200);

    await activePage.keyboard.press("Enter");
    await activePage.waitForTimeout(1500);

    return `Successfully posted response to comment ${commentIndex}.`;
  } catch (error) {
    return `Error posting response: ${error}`;
  }
}
