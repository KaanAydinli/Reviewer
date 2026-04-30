import { runAIReview } from "./index.js";

const projectUrl =
  process.argv[2] ??
  "https://www.overleaf.com/project/000000000000000000000000";

(async () => {
  console.log(`Running AI review for: ${projectUrl}\n`);
  const result = await runAIReview(projectUrl);
  process.exit(result.success ? 0 : 1);
})();
