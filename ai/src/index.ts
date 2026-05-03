import * as dotenv from "dotenv";
import {
	runReviewPipeline,
	type ReviewPipelineResult,
} from "./aireviewer/reviewPipeline.js";

dotenv.config();

/**
 * Public entry point for triggering an AI review against an Overleaf project.
 * Thin wrapper that normalizes inputs before delegating to the review pipeline.
 */
export async function runAIReview(
	projectNameOrLink: string,
	fileName?: string,
): Promise<ReviewPipelineResult> {
	const target = projectNameOrLink.trim();
	if (!target) {
		throw new Error("projectNameOrLink is required");
	}

	const trimmedFileName = fileName?.trim();

	return runReviewPipeline({
		projectNameOrLink: target,
		// Treat empty/whitespace-only fileName as "not provided" so the pipeline auto-selects.
		fileName: trimmedFileName && trimmedFileName.length > 0 ? trimmedFileName : undefined,
	});
}
