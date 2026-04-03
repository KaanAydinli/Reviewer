import type { Page } from "playwright";

export async function readPaper(page: Page): Promise<string> {
  try {
    const editor = page.locator(".cm-content[contenteditable='true']");
    await editor.waitFor({ timeout: 5000 });

    const lines = await page.locator(".cm-line").allTextContents();
    return lines.map((text, i) => `${i + 1}: ${text}`).join("\n");
  } catch (error) {
    return `Error reading paper: ${error}`;
  }
}
