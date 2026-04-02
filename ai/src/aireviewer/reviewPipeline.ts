import { setupBrowser } from "../browser";
import { cleanupBrowser } from "../context";
import { goToProject } from "./tools/goToProject";
import { readPaper } from "./tools/readPaper";
import { readComments } from "./tools/readComments";
import { OverleafAgent, type AgentReviewResult } from "./agent/OverleafAgent";

interface ReviewAgent {
  processReview(paperText: string, commentsText: string): Promise<AgentReviewResult>;
}

export interface ReviewPipelineOptions {
  projectNameOrLink: string;
  setupBrowserFn?: typeof setupBrowser;
  goToProjectFn?: typeof goToProject;
  readPaperFn?: typeof readPaper;
  readCommentsFn?: typeof readComments;
  createAgent?: () => ReviewAgent;
}

export interface ReviewPipelineResult {
  success: boolean;
  projectNameOrLink: string;
  navigationResult?: string;
  paperContent?: string;
  commentsContent?: string;
  agentResult?: AgentReviewResult;
  error?: string;
}

function isSuccessfulRead(content: string): boolean {
  return Boolean(content) && !content.includes("Error:");
}

export async function runReviewPipeline(
  options: ReviewPipelineOptions,
): Promise<ReviewPipelineResult> {
  const {
    projectNameOrLink,
    setupBrowserFn = setupBrowser,
    goToProjectFn = goToProject,
    readPaperFn = readPaper,
    readCommentsFn = readComments,
    createAgent = () => new OverleafAgent(),
  } = options;

  await setupBrowserFn();

  try {
    const agent = createAgent();

    const navigationResult = await goToProjectFn(projectNameOrLink);
    if (navigationResult.includes("Error:")) {
      return {
        success: false,
        projectNameOrLink,
        navigationResult,
        error: navigationResult,
      };
    }

    const paperContent = await readPaperFn();
    const commentsContent = await readCommentsFn();

    if (!isSuccessfulRead(paperContent) || !isSuccessfulRead(commentsContent)) {
      return {
        success: false,
        projectNameOrLink,
        navigationResult,
        paperContent,
        commentsContent,
        error: "Failed to read paper or comments correctly.",
      };
    }

    const agentResult = await agent.processReview(paperContent, commentsContent);

    return {
      success: true,
      projectNameOrLink,
      navigationResult,
      paperContent,
      commentsContent,
      agentResult,
    };
  } finally {
    await cleanupBrowser();
  }
}
