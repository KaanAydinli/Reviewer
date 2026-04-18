import * as dotenv from "dotenv";
import {
	runReviewPipeline,
	type ReviewPipelineResult,
} from "./aireviewer/reviewPipeline.js";

dotenv.config();

export async function runAIReview(
	projectNameOrLink: string,
): Promise<ReviewPipelineResult> {
	const target = projectNameOrLink.trim();
	if (!target) {
		throw new Error("projectNameOrLink is required");
	}

	return runReviewPipeline({
		projectNameOrLink: target,
	});
}
