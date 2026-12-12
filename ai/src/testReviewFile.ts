// Smoke test: runs runAIReview against a specific .tex file inside a project
// and prints a verbose diagnostic dump of the pipeline result.

import { runAIReview } from "./index.js";

const projectUrl = process.argv[2];
if (!projectUrl) {
  console.error("Usage: npm run test-review-file -- <overleaf-project-url>");
  process.exit(1);
}
const fileName = "second.tex";

// Surface stray async failures with non-zero exit code so CI catches them.
process.on("unhandledRejection", (reason) => {
  console.error("[unhandledRejection]", reason);
  process.exit(1);
});
process.on("uncaughtException", (err) => {
  console.error("[uncaughtException]", err);
  process.exit(1);
});

(async () => {
  console.log(`Running AI review for: ${projectUrl}`);
  console.log(`Target file: ${fileName}\n`);
  try {
    const result = await runAIReview(projectUrl, fileName);
    console.log("\n=== runAIReview returned ===");
    console.log("success:", result.success);
    console.log("navigationResult:", result.navigationResult);
    console.log("selectFileResult:", result.selectFileResult);
    if (result.error) console.log("error:", result.error);
    if (result.paperContent) {
      console.log("paperContent length:", result.paperContent.length);
      console.log("paperContent preview:", result.paperContent.slice(0, 400));
    }
    if (result.commentsContent) {
      console.log("commentsContent preview:", result.commentsContent.slice(0, 400));
    }
    if (result.agentResult) {
      console.log("agent toolCallCount:", result.agentResult.toolCallCount);
      console.log(
        "agent reviewerScores:",
        JSON.stringify(result.agentResult.reviewerScores, null, 2),
      );
    }
    process.exit(result.success ? 0 : 1);
  } catch (err) {
    console.error("[runAIReview threw]", err);
    process.exit(1);
  }
})();
