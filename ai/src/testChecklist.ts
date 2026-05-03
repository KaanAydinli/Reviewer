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

const HERE = path.dirname(fileURLToPath(import.meta.url));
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

function flattenQuestions(
  seed: SeedData,
  selected: string[],
): FlatQuestion[] {
  const out: FlatQuestion[] = [];
  for (const key of selected) {
    const std = seed[key];
    if (!std) {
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
    '  {"yes": [<indices>]}',
    "where <indices> is the 0-based indices of items the paper PLAUSIBLY satisfies.",
    "Be GENEROUS: if the paper appears to address the item — even partially,",
    "implicitly, or via standard practice for the kind of work it describes —",
    "include the index. Synonyms, paraphrases, and equivalent practices count.",
    "A discussion of related work counts as 'discussing state-of-art alternatives'.",
    "Examples in figures or tables count as 'running examples'.",
    "Acknowledged limitations count as 'discussing weaknesses'.",
    "Only exclude an item when the paper clearly does NOT address it.",
    "When in doubt, INCLUDE the index.",
    "Do not include any prose, explanations, or markdown — only the JSON object.",
  );
  return lines.join("\n");
}

function parseYesIndices(text: string, max: number): Set<number> {
  if (!text) return new Set();
  const match = text.match(/\{[^{}]*"yes"\s*:\s*\[[^\]]*\][^{}]*\}/s);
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
  const out = new Set<number>();
  if (obj && typeof obj === "object" && "yes" in obj) {
    const raw = (obj as { yes: unknown }).yes;
    if (Array.isArray(raw)) {
      for (const v of raw) {
        const n = Number(v);
        if (Number.isInteger(n) && n >= 0 && n < max) out.add(n);
      }
    }
  }
  return out;
}

async function main(): Promise<void> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error("ANTHROPIC_API_KEY is missing in environment.");
    process.exit(1);
  }

  const projectUrl =
    process.argv[2] ??
    "https://www.overleaf.com/project/000000000000000000000000";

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
      "You audit research papers against empirical-standard checklists. " +
      "You are GENEROUS: a paper satisfies a checklist item when it addresses " +
      "the underlying concern — partially, implicitly, by paraphrase, or via " +
      "standard practice for the kind of work it describes. Related-work " +
      "sections count as discussing alternatives; acknowledged limitations " +
      "count as discussing weaknesses; figures/tables/case examples count as " +
      "running examples. Only mark an item as not satisfied when the paper " +
      "clearly fails to address it. When in doubt, INCLUDE the item. " +
      "Reply with ONLY the requested JSON object.",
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
