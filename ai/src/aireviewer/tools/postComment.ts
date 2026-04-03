import type { Page } from "playwright";

export async function postComment(
  page: Page,
  lineNumber: number,
  commentText: string,
): Promise<string> {
  try {
    console.log(`\n--- Posting comment on line ${lineNumber} ---`);
    console.log(`[Agent Action] -> Comment Text: "${commentText}"`);

    const editor = page.locator(".cm-content[contenteditable='true']");
    await editor.waitFor({ timeout: 5000 });

    await editor.click({ force: true });
    await page.waitForTimeout(300);

    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);

    await editor.click({ position: { x: 100, y: 100 }, force: true });
    await page.waitForTimeout(300);

    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);

    const line = page.locator(".cm-line").nth(lineNumber - 1);
    if ((await line.count()) === 0) {
      return `Error: Line ${lineNumber} does not exist.`;
    }

    await line.click({ position: { x: 5, y: 5 }, force: true });
    await page.waitForTimeout(500);

    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+End");
    await page.waitForTimeout(300);

    await page.waitForTimeout(300);
    await page.keyboard.press("Control+Shift+C");

    await page.waitForTimeout(1000);

    const commentBox = page
      .locator('textarea[placeholder*="Add"], textarea[placeholder*="comment"]')
      .last();
    await commentBox.waitFor({ timeout: 5000 });

    await commentBox.focus();
    await page.waitForTimeout(200);
    await commentBox.fill(commentText);
    await page.waitForTimeout(300);

    await commentBox.click({ force: true });
    await page.waitForTimeout(200);
    await page.keyboard.press("Enter");

    await page.waitForTimeout(2000);

    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);

    await editor.click({ position: { x: 100, y: 100 }, force: true });
    await page.waitForTimeout(500);

    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);

    return `Successfully posted comment on line ${lineNumber}.`;
  } catch (error) {
    return `Error posting comment: ${error}`;
  }
}
