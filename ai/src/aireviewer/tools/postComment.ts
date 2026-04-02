import { activePage } from "../../context";

export async function postComment(
  lineNumber: number,
  commentText: string,
): Promise<string> {
  if (!activePage) return "Error: Browser not initialized.";
  try {
    console.log(`\n--- Posting comment on line ${lineNumber} ---`);
    console.log(`[Agent Action] -> Comment Text: "${commentText}"`);

    const editor = activePage.locator(".cm-content[contenteditable='true']");
    await editor.waitFor({ timeout: 5000 });

    await editor.click({ force: true });
    await activePage.waitForTimeout(300);

    await activePage.keyboard.press("Escape");
    await activePage.waitForTimeout(500);

    await editor.click({ position: { x: 100, y: 100 }, force: true });
    await activePage.waitForTimeout(300);

    await activePage.keyboard.press("Escape");
    await activePage.waitForTimeout(500);

    const line = activePage.locator(".cm-line").nth(lineNumber - 1);
    if ((await line.count()) === 0) {
      return `Error: Line ${lineNumber} does not exist.`;
    }

    await line.click({ position: { x: 5, y: 5 }, force: true });
    await activePage.waitForTimeout(500);

    await activePage.keyboard.press("Home");
    await activePage.keyboard.press("Shift+End");
    await activePage.waitForTimeout(300);

    await activePage.waitForTimeout(300);
    await activePage.keyboard.press("Control+Shift+C");

    await activePage.waitForTimeout(1000);

    const commentBox = activePage
      .locator('textarea[placeholder*="Add"], textarea[placeholder*="comment"]')
      .last();
    await commentBox.waitFor({ timeout: 5000 });

    await commentBox.focus();
    await activePage.waitForTimeout(200);
    await commentBox.fill(commentText);
    await activePage.waitForTimeout(300);

    await commentBox.click({ force: true });
    await activePage.waitForTimeout(200);
    await activePage.keyboard.press("Enter");

    await activePage.waitForTimeout(2000);

    await activePage.keyboard.press("Escape");
    await activePage.waitForTimeout(300);
    await activePage.keyboard.press("Escape");
    await activePage.waitForTimeout(500);

    await editor.click({ position: { x: 100, y: 100 }, force: true });
    await activePage.waitForTimeout(500);

    await activePage.keyboard.press("Escape");
    await activePage.waitForTimeout(300);

    return `Successfully posted comment on line ${lineNumber}.`;
  } catch (error) {
    return `Error posting comment: ${error}`;
  }
}
