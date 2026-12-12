// Standalone test harness: opens an Overleaf project, scrapes the paper text,
// then asks Claude Haiku which empirical-standards checklist items the paper
// clearly fails to address. Used to tune the checklist prompt independently
// of the full review pipeline.

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as dotenv from "dotenv";
import Anthropic from "@anthropic-ai/sdk";
import { setupBrowser } from "./browser.js";
import { cleanupBrowser } from "./context.js";
import { goToProject } from "./aireviewer/tools/goToProject.js";
import { readPaper } from "./aireviewer/tools/readPaper.js";

dotenv.config();

// ---------- Types ----------

interface ChecklistQuestion {
  category: string;
  prompt: string;
}

interface SeedStandard {
  name: string;
  description: string;
  questions: ChecklistQuestion[];
}

type SeedData = Record<string, SeedStandard>;

// ---------- Configuration ----------

const HERE = path.dirname(fileURLToPath(import.meta.url));
// Seed data is owned by the Python backend; we read it directly to avoid divergence.
const SEED_DATA_PATH = path.resolve(
  HERE,
  "..",
  "..",
  "backend",
  "app",
  "empirical_standards",
  "seed_data.json",
);

const HAIKU_MODEL =
  process.env.ANTHROPIC_HAIKU_MODEL ?? "claude-haiku-4-5";

const SELECTED_STANDARDS = ["EngineeringResearch"];

// ---------- Question loading ----------

function loadSeedData(): SeedData {
  const raw = fs.readFileSync(SEED_DATA_PATH, "utf-8");
  return JSON.parse(raw) as SeedData;
}

interface FlatQuestion {
  index: number;
  standard: string;
  category: string;
  prompt: string;
}

/**
 * Flatten a per-standard question tree into a single indexed list. Indices are
 * shared with the model so its JSON reply can be mapped back to questions.
 */
function flattenQuestions(
  seed: SeedData,
  selected: string[],
): FlatQuestion[] {
  const out: FlatQuestion[] = [];
  for (const key of selected) {
    const std = seed[key];
    if (!std) {
      // Non-fatal: skip unknown standard names so a typo doesn't abort the run.
      console.warn(`Unknown standard: ${key}`);
      continue;
    }
    for (const q of std.questions) {
      out.push({
        index: out.length,
        standard: std.name,
        category: q.category,
        prompt: q.prompt,
      });
    }
  }
  return out;
}

// ---------- Prompt building ----------

function buildPrompt(paperText: string, questions: FlatQuestion[]): string {
  const lines = [
    "PAPER CONTEXT (read this first):",
    "<<<PAPER>>>",
    paperText.trim() || "(no additional context available)",
    "<<<END PAPER>>>",
    "",
    "Now audit the paper above against the checklist below.",
    "",
    "CHECKLIST ITEMS — each is a positive claim the paper should satisfy.",
    "ITEMS:",
  ];
  for (const q of questions) {
    lines.push(`${q.index}. [${q.standard} / ${q.category}] ${q.prompt}`);
  }
  lines.push(
    "",
    "INSTRUCTIONS:",
    "Reply ONLY with a JSON object of the form:",
    '  {"no": [<indices>]}',
    "where <indices> are the 0-based indices of items the paper CLEARLY and",
    "OBVIOUSLY fails to address. Every other item — including any item you are",
    "uncertain about — is considered satisfied and MUST be omitted from the list.",
    "",
    "DEFAULT TO SATISFIED. The bar for excluding (i.e. listing in 'no') is",
    "high: the paper must visibly and unambiguously omit the concern. If the",
    "paper addresses the item even partially, implicitly, by paraphrase, by",
    "standard practice for the kind of work it describes, or only in passing —",
    "treat it as satisfied and DO NOT list it.",
    "",
    "Generosity guidance — count these as satisfied:",
    "- A related-work / background section counts as 'discussing state-of-art alternatives'.",
    "- Any figure, table, illustrative example or case counts as a 'running example'.",
    "- Any acknowledged limitation, threat-to-validity, or future-work note counts as 'discussing weaknesses'.",
    "- Any methods/approach/evaluation section counts as 'describing the methodology'.",
    "- Any reference list counts as 'citing prior work'.",
    "- Any reported numbers, plots, or experiments count as 'empirical evaluation'.",
    "- Any discussion of authors, affiliations, or acknowledgements addresses author/contribution items.",
    "",
    "When in doubt, OMIT the index (i.e. mark it satisfied). Listing an item",
    "in 'no' is reserved for cases where you are confident the paper does not",
    "address it at all.",
    "",
    "Do not include any prose, explanations, or markdown — only the JSON object.",
    'If every item appears satisfied, reply with: {"no": []}',
  );
  return lines.join("\n");
}

// ---------- Reply parsing ----------

/**
 * Convert the model's JSON reply into the set of "satisfied" indices.
 *
 * The model is asked for the indices the paper CLEARLY fails on. We invert
 * that to produce the "yes" set so uncertainty defaults to satisfied. For
 * backward-compat, a model that still answers with {"yes": [...]} is also
 * accepted and used directly.
 */
function parseYesIndices(text: string, max: number): Set<number> {
  // Empty reply → assume everything satisfied (defaults-to-satisfied policy).
  if (!text) return new Set(Array.from({ length: max }, (_, i) => i));

  // First try to pluck a JSON object out of mixed prose; fall back to whole-text parse.
  const match = text.match(
    /\{[^{}]*"(?:no|yes|indices)"\s*:\s*\[[^\]]*\][^{}]*\}/s,
  );
  let obj: unknown = null;
  if (match) {
    try {
      obj = JSON.parse(match[0]);
    } catch {
      obj = null;
    }
  }
  if (obj === null) {
    try {
      obj = JSON.parse(text);
    } catch {
      obj = null;
    }
  }

  const all = new Set<number>(Array.from({ length: max }, (_, i) => i));
  // Unparseable / non-object reply → treat everything as satisfied.
  if (!obj || typeof obj !== "object") return all;

  const coerce = (raw: unknown): Set<number> => {
    const s = new Set<number>();
    if (Array.isArray(raw)) {
      for (const v of raw) {
        const n = Number(v);
        if (Number.isInteger(n) && n >= 0 && n < max) s.add(n);
      }
    }
    return s;
  };

  if ("no" in obj) {
    // Preferred shape: invert the failed-indices list to produce the satisfied set.
    const noSet = coerce((obj as { no: unknown }).no);
    return new Set([...all].filter((i) => !noSet.has(i)));
  }
  if ("yes" in obj || "indices" in obj) {
    // Legacy shape: use the satisfied indices directly.
    const yesRaw =
      "yes" in obj
        ? (obj as { yes: unknown }).yes
        : (obj as { indices: unknown }).indices;
    return coerce(yesRaw);
  }
  return all;
}

// ---------- Main ----------

async function main(): Promise<void> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error("ANTHROPIC_API_KEY is missing in environment.");
    process.exit(1);
  }

  const projectUrl = process.argv[2];
  if (!projectUrl) {
    console.error("Usage: npm run test-checklist -- <overleaf-project-url>");
    process.exit(1);
  }

  console.log(`Running AI checklist test for: ${projectUrl}`);
  console.log(`Selected standards: ${SELECTED_STANDARDS.join(", ")}\n`);

  const seed = loadSeedData();
  const questions = flattenQuestions(seed, SELECTED_STANDARDS);
  if (questions.length === 0) {
    console.error("No questions to ask — aborting.");
    process.exit(1);
  }
  console.log(`Loaded ${questions.length} checklist items.\n`);

  const session = await setupBrowser();
  let paperText = "";
  try {
    const navResult = await goToProject(session.page, projectUrl);
    if (navResult.includes("Error:")) {
      console.error(`Navigation failed: ${navResult}`);
      process.exit(1);
    }
    paperText = await readPaper(session.page);
  } finally {
    await cleanupBrowser(session);
  }

  if (!paperText || paperText.startsWith("Error")) {
    console.error(`readPaper failed: ${paperText}`);
    process.exit(1);
  }
  console.log(`Paper text: ${paperText.length} chars\n`);

  const client = new Anthropic({ apiKey });
  const prompt = buildPrompt(paperText, questions);

  console.log("Sending checklist to Claude Haiku...\n");
  const response = await client.messages.create({
    model: HAIKU_MODEL,
    max_tokens: 2048,
    system:
      "You audit research papers against empirical-standard checklists with " +
      "a STRONG bias toward marking items as satisfied. A paper satisfies an " +
      "item whenever it addresses the underlying concern — partially, " +
      "implicitly, by paraphrase, by analogy, or via standard practice for " +
      "the kind of work it describes. Related-work sections count as " +
      "discussing alternatives; acknowledged limitations count as discussing " +
      "weaknesses; figures/tables/case examples count as running examples; " +
      "any methods or evaluation discussion counts as addressing methodology " +
      "and empirical evaluation. Only flag an item as unsatisfied when the " +
      "paper VISIBLY and UNAMBIGUOUSLY fails to address the concern at all. " +
      "When in doubt, treat the item as satisfied. Reply with ONLY the " +
      "requested JSON object listing the indices that clearly fail.",
    messages: [{ role: "user", content: prompt }],
  });

  const firstBlock = response.content[0];
  const replyText =
    firstBlock && firstBlock.type === "text" ? firstBlock.text : "";
  console.log("Raw model reply:");
  console.log(replyText);
  console.log();

  const yesSet = parseYesIndices(replyText, questions.length);

  console.log("=== CHECKLIST RESULTS ===");
  let yesCount = 0;
  for (const q of questions) {
    const mark = yesSet.has(q.index) ? "[YES]" : "[ no]";
    if (yesSet.has(q.index)) yesCount += 1;
    console.log(`${mark} (${q.standard} / ${q.category}) ${q.prompt}`);
  }
  console.log(
    `\nSatisfied ${yesCount}/${questions.length} items across ${SELECTED_STANDARDS.length} standard(s).`,
  );

  process.exit(0);
}

main().catch((err) => {
  console.error("testChecklist crashed:", err);
  process.exit(1);
});
