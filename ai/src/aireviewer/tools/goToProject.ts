import { activePage } from "../../context";

function isOverleafProjectLink(value: string): boolean {
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase();
    const isOverleafHost = host === "overleaf.com" || host.endsWith(".overleaf.com");
    return isOverleafHost && parsed.pathname.startsWith("/project/");
  } catch {
    return false;
  }
}

export async function goToProject(projectNameOrLink: string): Promise<string> {
  if (!activePage) return "Error: Browser not initialized.";
  try {
    if (isOverleafProjectLink(projectNameOrLink)) {
      await activePage.goto(projectNameOrLink);

      await activePage.waitForURL(/\/project\/.+/, { timeout: 20000 });
      const editor = activePage.locator(".cm-content[contenteditable='true']");
      await editor.waitFor({ timeout: 20000 });

      return `Successfully opened project link: ${projectNameOrLink}`;
    }

    await activePage.goto("https://www.overleaf.com/project");

    const projectLink = activePage
      .locator("a.dash-cell-name")
      .filter({ hasText: new RegExp(`^${projectNameOrLink}$`, "i") })
      .first();

    const fallbackLink = activePage
      .locator(`a:text-is("${projectNameOrLink}")`)
      .first();

    if (await projectLink.isVisible()) {
      await projectLink.click();
    } else if (await fallbackLink.isVisible()) {
      await fallbackLink.click();
    } else {
      return `Error: Could not find project named "${projectNameOrLink}".`;
    }

    await activePage.waitForURL(/\/project\/.+/, { timeout: 20000 });
    const editor = activePage.locator(".cm-content[contenteditable='true']");
    await editor.waitFor({ timeout: 20000 });

    return `Successfully opened project: ${projectNameOrLink}`;
  } catch (error) {
    return `Error opening project ${projectNameOrLink}: ${error}`;
  }
}
