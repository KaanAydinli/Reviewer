import type { Page } from "playwright";

const COMMENT_TEXTAREA_SELECTOR = [
  ".review-panel textarea",
  ".review-panel-comment-input",
  '[data-testid="review-panel"] textarea',
  'textarea[placeholder*="Add comment"]',
  'textarea[placeholder*="Leave a comment"]',
  'textarea[placeholder*="Reply"]',
].join(", ");

async function getVisibleCommentBox(page: Page) {
  const boxes = page.locator(COMMENT_TEXTAREA_SELECTOR);
  const count = await boxes.count();
  for (let i = count - 1; i >= 0; i--) {
    const box = boxes.nth(i);
    if (await box.isVisible().catch(() => false)) {
      return box;
    }
  }
  return null;
}

async function commentTextExists(page: Page, commentText: string): Promise<boolean> {
  const expected = commentText.trim();
  if (!expected) return false;
  return await page.evaluate((text: string) => {
    const normalize = (value: string) => value.replace(/\s+/g, " ").trim();
    const wanted = normalize(text);
    const nodes = Array.from(
      document.querySelectorAll(
        ".review-panel-comment-body, .review-panel-entry-comment, .review-panel-comment-wrapper",
      ),
    );
    return nodes.some((node) => normalize(node.textContent || "").includes(wanted));
  }, expected).catch(() => false);
}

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

    if (await commentTextExists(page, commentText)) {
      return `Successfully posted comment on ${rangeLabel} earlier; duplicate post skipped.`;
    }

    await editor.click({ force: true });
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);

    // Use CM6 only to scroll startLine into view and validate bounds.
    // We do NOT dispatch a selection — programmatic selection causes Overleaf
    // to reset the selection and close the comment box.
    const scrollResult = await page.evaluate(
      ({ start, end }: { start: number; end: number }) => {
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
        if (start > totalLines) return `Error: Line ${start} is out of bounds. Document only has ${totalLines} lines.`;
        if (end > totalLines) return `Error: Line ${end} is out of bounds. Document only has ${totalLines} lines.`;

        // Move cursor to startLine (no selection) just to scroll it into view
        const startFrom = ((doc["line"] as (n: number) => AnyObj)(start))["from"] as number;
        (targetView["dispatch"] as (tr: unknown) => void)({
          selection: { anchor: startFrom, head: startFrom },
          scrollIntoView: true,
        });
        if (typeof targetView["focus"] === "function") (targetView["focus"] as () => void)();
        return "ok";
      },
      { start: startLine, end: endLine },
    );

    if (scrollResult !== "ok") return scrollResult;
    await page.waitForTimeout(500);

    // CM dispatch already placed the cursor at the start of startLine and
    // scrolled it into view. Don't try to click .cm-line.nth(startLine - 1) —
    // CodeMirror virtualizes lines, so DOM index does NOT match document line
    // number once we've scrolled past the first viewport.
    await page.keyboard.press("Home");
    await page.waitForTimeout(150);

    if (startLine === endLine) {
      await page.keyboard.press("Shift+End");
      await page.keyboard.press("Shift+End");
    } else {
      const lineDelta = endLine - startLine;
      for (let i = 0; i < lineDelta; i++) {
        await page.keyboard.press("Shift+ArrowDown");
      }
      await page.keyboard.press("Shift+End");
      await page.keyboard.press("Shift+End");
    }

    await page.waitForTimeout(300);
    await page.keyboard.press(isMac ? "Meta+Shift+C" : "Control+Shift+C");
    await page.waitForTimeout(1000);

    const deadline = Date.now() + 5000;
    let commentBox = await getVisibleCommentBox(page);
    while (!commentBox && Date.now() < deadline) {
      await page.waitForTimeout(200);
      commentBox = await getVisibleCommentBox(page);
    }
    if (!commentBox) {
      return "Error: Comment dialog did not expose a visible review-panel textarea. Aborting to avoid writing into the document text.";
    }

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
