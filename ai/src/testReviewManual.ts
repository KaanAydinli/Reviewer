/**
 * Manual test for the AI review agent — no browser, no Overleaf needed.
 *
 * Stubs out all Playwright steps and feeds a hardcoded paper text directly
 * to OverleafAgent. Use this to verify the Anthropic API key and agent logic
 * independently of the browser/Overleaf setup.
 *
 * Usage:
 *   npx ts-node --esm src/testReviewManual.ts
 *   npx tsx src/testReviewManual.ts
 *   node --env-file=.env --loader ts-node/esm src/testReviewManual.ts
 *
 * Or after build:
 *   node --env-file=.env dist/testReviewManual.js
 */

import * as dotenv from "dotenv";
import { runReviewPipeline } from "./aireviewer/reviewPipeline.js";
import type { Page } from "playwright";

dotenv.config();

const PAPER_TEXT = `
\\documentclass{article}
\\title{Attention Is All You Need}
\\author{Test Author}
\\begin{document}
\\maketitle

\\begin{abstract}
The dominant sequence transduction models are based on complex recurrent or
convolutional neural networks. We propose a new simple network architecture,
the Transformer, based solely on attention mechanisms. Experiments on two machine
translation tasks show these models to be superior in quality while being more
parallelizable and requiring significantly less time to train.
\\end{abstract}

\\section{Introduction}
Recurrent neural networks, long short-term memory and gated recurrent neural networks
in particular, have been firmly established as state of the art approaches in sequence
modeling and transduction problems such as language modeling and machine translation.

\\section{Related Work}
Sequential computation is the central challenge shared by many works in neural machine
translation. The fundamental constraint of sequential computation remains.

\\section{Model Architecture}
The Transformer follows an encoder-decoder structure using stacked self-attention and
point-wise, fully connected layers for both the encoder and decoder.

\\section{Conclusion}
We presented the Transformer, the first sequence transduction model based entirely on
attention, replacing the recurrent layers most commonly used in encoder-decoder architectures
with multi-headed self-attention.

\\bibliographystyle{plain}
\\bibliography{refs}
\\end{document}
`;

// Stub out all browser/Overleaf interactions
const noopPage = {} as Page;

(async () => {
  console.log("=== Manual AI Review Test ===");
  console.log("Skipping browser/Overleaf — feeding paper text directly to the agent.\n");

  // Inject stubs for every external step so the pipeline never touches a browser:
  // setupBrowser → noop session, goToProject → success, readPaper → fixture text,
  // readCommentThreads → empty list (so the agent posts a fresh review).
  const result = await runReviewPipeline({
    projectNameOrLink: "manual-test-document",
    setupBrowserFn: async () => ({ page: noopPage, context: { close: async () => {} } as any }),
    goToProjectFn: async (_page, link) => `Successfully opened project link: ${link}`,
    readPaperFn: async () => PAPER_TEXT,
    readCommentThreadsFn: async () => [],
  });

  if (!result.success) {
    console.error("Review failed:", result.error);
    console.error("Details:", JSON.stringify(result, null, 2));
    process.exit(1);
  }

  const agent = result.agentResult;
  console.log("=== Review completed ===\n");
  console.log("Tool calls made:", agent?.toolCallCount ?? 0);
  console.log("Reviewer scores:", agent?.reviewerScores?.length ?? 0);
  if (agent?.reviewerScores?.length) {
    for (const s of agent.reviewerScores) {
      console.log(`  ${JSON.stringify(s)}`);
    }
  }
  console.log("\nFull result:");
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
})();
