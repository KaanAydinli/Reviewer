import type { Page } from "playwright";
import { setupBrowser } from "./browser.js";
import { goToProject } from "./aireviewer/tools/goToProject.js";

// ---------- Editor DOM extraction ----------

/**
 * Read the entire editor document via the CodeMirror 6 view object exposed on the DOM.
 * Falls back to scraping visible .cm-line nodes when the internal view is not reachable
 * (e.g. virtualization hides off-screen content but at least returns something usable).
 */
export async function getFullDocText(page: Page): Promise<string> {
  const editor = page.locator(".cm-content[contenteditable='true']");
  await editor.waitFor({ timeout: 5000 });

  const text = await page.evaluate(() => {
    type AnyObj = Record<string, unknown>;
    const contentEl = document.querySelector(
      ".cm-content[contenteditable='true']",
    ) as AnyObj | null;
    let view = (contentEl?.["cmView"] as AnyObj | undefined)?.["view"] as
      | AnyObj
      | undefined;

    // Fallback: CM6 sometimes attaches the view under a non-stable own-property name on .cm-editor.
    // Sniff for any property that looks like a view (has dispatch + state).
    if (!view) {
      const editorEl = document.querySelector(".cm-editor") as AnyObj | null;
      if (editorEl) {
        for (const key of Object.getOwnPropertyNames(editorEl)) {
          const v = editorEl[key] as AnyObj | undefined;
          if (v && typeof v["dispatch"] === "function" && v["state"]) {
            view = v;
            break;
          }
        }
      }
    }

    if (!view) return null;
    const doc = (view["state"] as AnyObj)["doc"] as AnyObj;
    const toStr = doc["toString"] as () => string;
    return toStr.call(doc);
  });

  if (typeof text === "string" && text.length > 0) {
    return text;
  }

  // Last-resort fallback: visible lines only — incomplete but better than empty.
  const lines = await page.locator(".cm-line").allTextContents();
  return lines.join("\n");
}

// ---------- LaTeX brace / command scanning ----------

/**
 * Walk a LaTeX source string from an opening `{` and return the matching block.
 * Skips brace characters preceded by a backslash (e.g. `\{`) so escaped braces
 * are not counted toward nesting depth.
 */
function findBalancedBraceBlock(
  source: string,
  openBraceIdx: number,
): { content: string; end: number } | null {
  if (source[openBraceIdx] !== "{") return null;
  let depth = 0;
  for (let i = openBraceIdx; i < source.length; i++) {
    const ch = source[i];
    const prev = i > 0 ? source[i - 1] : "";
    if (prev === "\\") continue;
    if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return { content: source.slice(openBraceIdx + 1, i), end: i };
      }
    }
  }
  return null;
}

/**
 * Collect all `{...}` payloads of `\command[opt]{...}` occurrences in source,
 * using brace-balanced extraction so nested groups are preserved.
 */
function findLatexCommandArgs(source: string, command: string): string[] {
  const blocks: string[] = [];
  const pattern = new RegExp(
    `\\\\${command}\\b\\s*(?:\\[[^\\]]*\\])?\\s*\\{`,
    "g",
  );
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(source)) !== null) {
    const openIdx = m.index + m[0].length - 1;
    const block = findBalancedBraceBlock(source, openIdx);
    if (!block) {
      // Malformed/unterminated group — advance past the match and keep scanning.
      pattern.lastIndex = m.index + m[0].length;
      continue;
    }
    blocks.push(block.content);
    pattern.lastIndex = block.end + 1;
  }
  return blocks;
}

function stripComments(latex: string): string {
  // Drop %-comments, but keep escaped `\%` literals.
  return latex.replace(/(?<!\\)%[^\n]*/g, "");
}

// ---------- Author cleanup heuristics ----------

// Commands whose entire argument is metadata noise (footnotes, affiliations, ORCID, …)
// and should be removed before name extraction.

const DROP_COMMANDS = [
  "thanks",
  "footnote",
  "inst",
  "affil",
  "affiliation",
  "address",
  "email",
  "altaffilmark",
  "footnotemark",
  "IEEEauthorrefmark",
  "IEEEauthorblockA",
  "textsuperscript",
  "textsubscript",
  "ref",
  "label",
  "orcid",
];

/**
 * Strip LaTeX markup from a single author fragment, returning a plain-text name.
 * Sequence: drop noise commands → flatten formatting → remove sub/sup markers →
 * collapse whitespace and trim punctuation.
 */
function cleanAuthorString(raw: string): string {
  let s = raw;

  // First pass: remove noise commands together with their balanced `{...}` payload.
  for (const cmd of DROP_COMMANDS) {
    const re = new RegExp(`\\\\${cmd}\\s*(?:\\[[^\\]]*\\])?\\s*\\{`, "g");
    let match: RegExpExecArray | null;
    while ((match = re.exec(s)) !== null) {
      const open = match.index + match[0].length - 1;
      const block = findBalancedBraceBlock(s, open);
      if (!block) break;
      s = s.slice(0, match.index) + " " + s.slice(block.end + 1);
      re.lastIndex = match.index;
    }
  }

  // Strip math, keep inner text of single-arg formatting commands, drop the rest.
  s = s.replace(/\$[^$]*\$/g, " ");
  s = s.replace(/\\[A-Za-z]+\s*(?:\[[^\]]*\])?\s*\{([^{}]*)\}/g, " $1 ");
  s = s.replace(/\\[A-Za-z]+\*?/g, " ");
  // Sub/superscript markers used for affiliation refs (e.g. `^{1}`, `_a`).
  s = s.replace(/[\^_]\{[^}]*\}/g, " ");
  s = s.replace(/[\^_][A-Za-z0-9*†‡§¶]/g, " ");
  s = s.replace(/[*†‡§¶]/g, " ");
  s = s.replace(/\\\\/g, " ");
  s = s.replace(/[{}]/g, " ");
  s = s.replace(/~/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  s = s.replace(/^[\s,;.\-*]+|[\s,;.\-*]+$/g, "");
  return s;
}

/**
 * Split an `\author{...}` (or similar) block into individual author fragments.
 * Prefers `\and`, then `\\` line breaks, then a comma-followed-by-capital heuristic.
 */
function splitAuthorBlock(block: string): string[] {
  if (/\\and\b/.test(block)) {
    // After splitting on \and, only keep text up to the first `\\` (drops trailing affiliations).
    return block.split(/\\and\b/).map((part) => part.split(/\\\\/)[0]);
  }
  if (/\\\\/.test(block)) {
    return block.split(/\\\\/);
  }
  // Final heuristic: comma followed by a capital letter usually delimits names
  // without splitting things like "John A. Smith" or "Smith, Jr.".
  return block.split(/\s*,\s+(?=[A-ZÀ-Ö])/);
}

function isPlausibleName(s: string): boolean {
  // Reject overly short/long strings, missing letters, emails, or pure digits.
  if (s.length < 2 || s.length > 120) return false;
  if (!/[A-Za-zÀ-ÖØ-öø-ÿ]/.test(s)) return false;
  if (/@/.test(s)) return false;
  if (/^\d+$/.test(s)) return false;
  return true;
}

// ---------- Public extractors ----------

/**
 * Parse author names from LaTeX source. Tries IEEE author macros first, then
 * generic `\author{...}`, then `\name{...}` (used by some templates) before
 * giving up. Names are de-duplicated case-insensitively.
 */
export function parseAuthorsFromLatex(rawSource: string): string[] {
  const source = stripComments(rawSource);
  const collected: string[] = [];

  const ieeeBlocks = findLatexCommandArgs(source, "IEEEauthorblockN");
  for (const block of ieeeBlocks) {
    for (const part of splitAuthorBlock(block)) {
      const cleaned = cleanAuthorString(part);
      if (cleaned) collected.push(cleaned);
    }
  }

  if (collected.length === 0) {
    const authorBlocks = findLatexCommandArgs(source, "author");
    for (const block of authorBlocks) {
      for (const part of splitAuthorBlock(block)) {
        const cleaned = cleanAuthorString(part);
        if (cleaned) collected.push(cleaned);
      }
    }
  }

  if (collected.length === 0) {
    const nameBlocks = findLatexCommandArgs(source, "name");
    for (const block of nameBlocks) {
      for (const part of splitAuthorBlock(block)) {
        const cleaned = cleanAuthorString(part);
        if (cleaned) collected.push(cleaned);
      }
    }
  }

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const name of collected) {
    const key = name.toLowerCase();
    if (!seen.has(key) && isPlausibleName(name)) {
      seen.add(key);
      unique.push(name);
    }
  }
  return unique;
}

/**
 * End-to-end author extraction: opens the Overleaf project in a headless browser,
 * scrapes the active document text, and runs LaTeX-aware parsing on it.
 */
export async function extractAuthorsFromOverleaf(
  projectNameOrLink: string,
): Promise<string[]> {
  const { page, context } = await setupBrowser();
  try {
    const navResult = await goToProject(page, projectNameOrLink);
    if (navResult.startsWith("Error")) {
      throw new Error(navResult);
    }
    const text = await getFullDocText(page);
    return parseAuthorsFromLatex(text);
  } finally {
    await context.close();
  }
}
