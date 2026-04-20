import type { Page } from "playwright";

export async function postCommentOnRange(
  page: Page,
  startLine: number,
  endLine: number,
  commentText: string,
): Promise<string> {
  try {
    const rangeLabel = startLine === endLine
      ? `line ${startLine}`
      : `lines ${startLine}–${endLine}`;
    console.log(`\n--- Posting comment on ${rangeLabel} ---`);
    console.log(`[Agent Action] -> Comment Text: "${commentText}"`);

    if (startLine > endLine) {
      return `Error: startLine (${startLine}) is greater than endLine (${endLine}). Please provide a valid range.`;
    }

    const isMac = process.platform === "darwin";
    const editor = page.locator(".cm-content[contenteditable='true']");
    await editor.waitFor({ timeout: 5000 });

    await editor.click({ force: true });
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    await editor.focus();
    await page.waitForTimeout(200);

    // Use CodeMirror 6 API to place the selection on exact logical lines,
    // bypassing soft-wrap which makes ArrowDown move by visual lines instead.
    const result = await page.evaluate(
      ({ start, end }: { start: number; end: number }) => {
        type AnyObj = Record<string, unknown>;

        const contentEl = document.querySelector(
          ".cm-content[contenteditable='true']",
        ) as AnyObj | null;
        const view = (contentEl?.["cmView"] as AnyObj | undefined)?.["view"] as AnyObj | undefined;

        if (!view) {
          // Fallback: walk .cm-editor own properties for {state, dispatch}
          const editorEl = document.querySelector(".cm-editor") as AnyObj | null;
          if (editorEl) {
            for (const key of Object.getOwnPropertyNames(editorEl)) {
              const v = editorEl[key] as AnyObj | undefined;
              if (v && typeof v["dispatch"] === "function" && v["state"]) {
                const state = v["state"] as AnyObj;
                const doc = state["doc"] as AnyObj;
                if (typeof doc["lines"] !== "number") continue;
                const totalLines = doc["lines"] as number;
                if (start > totalLines) return `Error: Line ${start} is out of bounds. Document only has ${totalLines} lines.`;
                if (end > totalLines) return `Error: Line ${end} is out of bounds. Document only has ${totalLines} lines.`;
                const lineStart = (doc["line"] as (n: number) => AnyObj)(start);
                const lineEnd = (doc["line"] as (n: number) => AnyObj)(end);
                ;(v["dispatch"] as (tr: unknown) => void)({
                  selection: { anchor: lineStart["from"], head: lineEnd["to"] },
                  scrollIntoView: true,
                });
                if (typeof v["focus"] === "function") {
                  (v["focus"] as () => void)();
                }
                document.dispatchEvent(new Event("selectionchange"));
                return "ok";
              }
            }
          }
          return "Error: Could not find CodeMirror view.";
        }

        const state = view["state"] as AnyObj;
        const doc = state["doc"] as AnyObj;
        const totalLines = doc["lines"] as number;

        if (start > totalLines) return `Error: Line ${start} is out of bounds. Document only has ${totalLines} lines.`;
        if (end > totalLines) return `Error: Line ${end} is out of bounds. Document only has ${totalLines} lines.`;

        const lineStart = (doc["line"] as (n: number) => AnyObj)(start);
        const lineEnd = (doc["line"] as (n: number) => AnyObj)(end);

        ;(view["dispatch"] as (tr: unknown) => void)({
          selection: { anchor: lineStart["from"], head: lineEnd["to"] },
          scrollIntoView: true,
        });

        // Focus the CM6 view so keyboard shortcuts work after selection
        if (typeof view["focus"] === "function") {
          (view["focus"] as () => void)();
        }

        // Fire selectionchange so Overleaf's UI recognises the new selection
        document.dispatchEvent(new Event("selectionchange"));

        return "ok";
      },
      { start: startLine, end: endLine },
    );

    if (result !== "ok") {
      return result;
    }

    await page.waitForTimeout(400);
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

    return `Successfully posted comment on ${rangeLabel}.`;
  } catch (error) {
    return `Error posting comment on range: ${error}`;
  }
}
