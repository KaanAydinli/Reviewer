import { setupBrowser } from "./browser.js";
import { goToProject } from "./aireviewer/tools/goToProject.js";
import { getFullDocText } from "./extractAuthors.js";

// ---------- LaTeX brace / command scanning ----------

/**
 * Walk a LaTeX source string from an opening `{` and return the matching block.
 * Skips brace characters preceded by a backslash so escaped braces don't affect depth.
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

// ---------- Title cleanup heuristics ----------

// Commands whose argument is metadata noise (footnotes, citations, refs) and
// should be dropped together with their `{...}` payload before extracting text.
const DROP_COMMANDS_WITH_ARGS = [
  "thanks",
  "footnote",
  "footnotemark",
  "altaffilmark",
  "ref",
  "label",
  "cite",
  "citep",
  "citet",
];

// Formatting commands whose visible argument should be inlined back into the title
// (e.g. `\textbf{Foo}` → `Foo`).
const KEEP_CONTENT_COMMANDS = [
  "textit",
  "textbf",
  "emph",
  "text",
  "texttt",
  "textsc",
  "textsf",
  "textrm",
  "mathrm",
  "mathbf",
  "mathit",
  "uppercase",
  "lowercase",
  "MakeUppercase",
  "MakeLowercase",
];

/**
 * Strip LaTeX markup from a title string, returning plain text. Drops noise
 * commands wholesale, then inlines content of formatting commands, and finally
 * collapses leftover macros and whitespace.
 */
function cleanTitleString(raw: string): string {
  let s = raw;

  // First pass: strip noise commands together with their balanced argument.
  for (const cmd of DROP_COMMANDS_WITH_ARGS) {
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

  // Second pass: keep the visible content of formatting wrappers like \textbf{...}.
  for (const cmd of KEEP_CONTENT_COMMANDS) {
    const re = new RegExp(
      `\\\\${cmd}\\s*(?:\\[[^\\]]*\\])?\\s*\\{([^{}]*)\\}`,
      "g",
    );
    s = s.replace(re, " $1 ");
  }

  // Inline math contents, then drop remaining single-arg commands and lone macros.
  s = s.replace(/\$([^$]*)\$/g, " $1 ");
  s = s.replace(/\\[A-Za-z]+\s*(?:\[[^\]]*\])?\s*\{([^{}]*)\}/g, " $1 ");
  s = s.replace(/\\[A-Za-z]+\*?/g, " ");
  s = s.replace(/\\\\/g, " ");
  s = s.replace(/[{}]/g, " ");
  s = s.replace(/~/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  s = s.replace(/^[\s,;.\-*]+|[\s,;.\-*]+$/g, "");
  return s;
}

// ---------- Public extractors ----------

/**
 * Parse the document title from LaTeX source by scanning `\title{...}` blocks
 * and returning the first non-empty cleaned result.
 */
export function parseTitleFromLatex(rawSource: string): string {
  const source = stripComments(rawSource);
  const blocks = findLatexCommandArgs(source, "title");
  for (const block of blocks) {
    const cleaned = cleanTitleString(block);
    if (cleaned) return cleaned;
  }
  return "";
}

/**
 * End-to-end title extraction: opens the Overleaf project in a headless browser,
 * scrapes the active document text, and runs LaTeX-aware parsing on it.
 */
export async function extractTitleFromOverleaf(
  projectNameOrLink: string,
): Promise<string> {
  const { page, context } = await setupBrowser();
  try {
    const navResult = await goToProject(page, projectNameOrLink);
    if (navResult.startsWith("Error")) {
      throw new Error(navResult);
    }
    const text = await getFullDocText(page);
    return parseTitleFromLatex(text);
  } finally {
    await context.close();
  }
}
