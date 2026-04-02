import { activePage } from "../../context";

export async function readPaper(): Promise<string> {
  if (!activePage) return "Error: Browser not initialized.";
  try {
    const editor = activePage.locator(".cm-content[contenteditable='true']");
    await editor.waitFor({ timeout: 5000 });

    const lines = await activePage.locator(".cm-line").allTextContents();
    return lines.map((text, i) => `${i + 1}: ${text}`).join("\n");
  } catch (error) {
    return `Error reading paper: ${error}`;
  }
}
