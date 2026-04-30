import type { Page } from "playwright";

export async function postComment(
  page: Page,
  lineNumber: number,
  commentText: string,
): Promise<string> {
  try {
    console.log(`\n--- Posting comment on line ${lineNumber} ---`);
    console.log(`[Agent Action] -> Comment Text: "${commentText}"`);

    const isMac = process.platform === "darwin";
    const editor = page.locator(".cm-content[contenteditable='true']");
    await editor.waitFor({ timeout: 5000 });

    await editor.click({ force: true });
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);

    // Use CM6 to place cursor at start of `lineNumber` and scroll into view.
    // We do NOT touch DOM-indexed `.cm-line` because CodeMirror virtualizes
    // lines — DOM index does not match document line number after scrolling.
    const scrollResult = await page.evaluate(
      ({ line }: { line: number }) => {
        type AnyObj = Record<string, unknown>;

        const contentEl = document.querySelector(".cm-content[contenteditable='true']") as AnyObj | null;
        let targetView = (contentEl?.["cmView"] as AnyObj | undefined)?.["view"] as AnyObj | undefined;

        if (!targetView) {
          const editorEl = document.querySelector(".cm-editor") as AnyObj | null;
          if (editorEl) {
            for (const key of Object.getOwnPropertyNames(editorEl)) {
              const v = editorEl[key] as AnyObj | undefined;
              if (v && typeof v["dispatch"] === "function" && v["state"]) {
                targetView = v;
                break;
              }
            }
          }
        }

        if (!targetView) return "Error: Could not find CodeMirror view.";

        const doc = (targetView["state"] as AnyObj)["doc"] as AnyObj;
        const totalLines = doc["lines"] as number;
        if (line > totalLines) {
          return `Error: Line ${line} is out of bounds. Document only has ${totalLines} lines.`;
        }

        const lineFrom = ((doc["line"] as (n: number) => AnyObj)(line))["from"] as number;
        (targetView["dispatch"] as (tr: unknown) => void)({
          selection: { anchor: lineFrom, head: lineFrom },
          scrollIntoView: true,
        });
        if (typeof targetView["focus"] === "function") (targetView["focus"] as () => void)();
        return "ok";
      },
      { line: lineNumber },
    );

    if (scrollResult !== "ok") return scrollResult;
    await page.waitForTimeout(500);

    // Cursor is now at start of the target line; select the entire line.
    await page.keyboard.press("Home");
    await page.waitForTimeout(150);
    await page.keyboard.press("Shift+End");
    await page.keyboard.press("Shift+End");
    await page.waitForTimeout(300);

    await page.keyboard.press(isMac ? "Meta+Shift+C" : "Control+Shift+C");
    await page.waitForTimeout(1000);

    const commentBox = page
      .locator('textarea[placeholder*="Add"], textarea[placeholder*="comment"], textarea[placeholder*="Leave"], textarea[placeholder*="Write"], .review-panel textarea')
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
