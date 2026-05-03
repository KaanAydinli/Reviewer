// Smoke test: runs runAIReview against a project URL (CLI arg or hardcoded default)
// and exits with a status code reflecting success.

import { runAIReview } from "./index.js";

const projectUrl =
  process.argv[2] ??
  "https://www.overleaf.com/project/000000000000000000000000";

(async () => {
  console.log(`Running AI review for: ${projectUrl}\n`);
  const result = await runAIReview(projectUrl);
  process.exit(result.success ? 0 : 1);
})();
