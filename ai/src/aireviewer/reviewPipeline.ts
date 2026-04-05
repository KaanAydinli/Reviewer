import { setupBrowser } from "../browser.js";
import { cleanupBrowser } from "../context.js";
import { goToProject } from "./tools/goToProject.js";
import { readPaper } from "./tools/readPaper.js";
import { readComments } from "./tools/readComments.js";
import { createToolExecutor } from "./tools/index.js";
import { OverleafAgent, type AgentReviewResult } from "./agent/OverleafAgent.js";

interface ReviewAgent {
  processReview(paperText: string, commentsText: string): Promise<AgentReviewResult>;
}

export interface ReviewPipelineOptions {
  projectNameOrLink: string;
  setupBrowserFn?: typeof setupBrowser;
  goToProjectFn?: typeof goToProject;
  readPaperFn?: typeof readPaper;
  readCommentsFn?: typeof readComments;
  createAgent?: (toolExecutor: (name: string, args: string | undefined) => Promise<string>) => ReviewAgent;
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
    createAgent = (toolExecutor) => new OverleafAgent({ toolExecutor }),
  } = options;

  const session = await setupBrowserFn();

  try {
    const toolExecutor = createToolExecutor(session.page);
    const agent = createAgent(toolExecutor);

    const navigationResult = await goToProjectFn(session.page, projectNameOrLink);
    if (navigationResult.includes("Error:")) {
      return {
        success: false,
        projectNameOrLink,
        navigationResult,
        error: navigationResult,
      };
    }

    const paperContent = await readPaperFn(session.page);
    const commentsContent = await readCommentsFn(session.page);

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
    await cleanupBrowser(session);
  }
}
