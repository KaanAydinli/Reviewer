import type { Page } from "playwright";
import { setupBrowser } from "./browser.js";
import { goToProject } from "./aireviewer/tools/goToProject.js";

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

  const lines = await page.locator(".cm-line").allTextContents();
  return lines.join("\n");
}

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
      pattern.lastIndex = m.index + m[0].length;
      continue;
    }
    blocks.push(block.content);
    pattern.lastIndex = block.end + 1;
  }
  return blocks;
}

function stripComments(latex: string): string {
  return latex.replace(/(?<!\\)%[^\n]*/g, "");
}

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

function cleanAuthorString(raw: string): string {
  let s = raw;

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

  s = s.replace(/\$[^$]*\$/g, " ");
  s = s.replace(/\\[A-Za-z]+\s*(?:\[[^\]]*\])?\s*\{([^{}]*)\}/g, " $1 ");
  s = s.replace(/\\[A-Za-z]+\*?/g, " ");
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

function splitAuthorBlock(block: string): string[] {
  if (/\\and\b/.test(block)) {
    return block.split(/\\and\b/).map((part) => part.split(/\\\\/)[0]);
  }
  if (/\\\\/.test(block)) {
    return block.split(/\\\\/);
  }
  return block.split(/\s*,\s+(?=[A-ZÀ-Ö])/);
}

function isPlausibleName(s: string): boolean {
  if (s.length < 2 || s.length > 120) return false;
  if (!/[A-Za-zÀ-ÖØ-öø-ÿ]/.test(s)) return false;
  if (/@/.test(s)) return false;
  if (/^\d+$/.test(s)) return false;
  return true;
}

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
