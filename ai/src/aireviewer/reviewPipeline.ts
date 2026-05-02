import { setupBrowser } from "../browser.js";
import { cleanupBrowser } from "../context.js";
import { goToProject } from "./tools/goToProject.js";
import { readPaper } from "./tools/readPaper.js";
import {
  readCommentThreads,
  formatCommentThreads,
  filterOutAiReviewer,
  type CommentThread,
} from "./tools/readComments.js";
import { createToolExecutor } from "./tools/index.js";
import { OverleafAgent, type AgentReviewResult } from "./agent/OverleafAgent.js";

interface ReviewAgent {
  processReview(
    paperText: string,
    commentsText: string,
    humanReviewerThreads: CommentThread[],
  ): Promise<AgentReviewResult>;
}

export interface ReviewPipelineOptions {
  projectNameOrLink: string;
  setupBrowserFn?: typeof setupBrowser;
  goToProjectFn?: typeof goToProject;
  readPaperFn?: typeof readPaper;
  readCommentThreadsFn?: typeof readCommentThreads;
  createAgent?: (toolExecutor: (name: string, args: string | undefined) => Promise<string>) => ReviewAgent;
}

export interface ReviewPipelineResult {
  success: boolean;
  projectNameOrLink: string;
  navigationResult?: string;
  paperContent?: string;
  commentsContent?: string;
  humanReviewerThreads?: CommentThread[];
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
    readCommentThreadsFn = readCommentThreads,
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

    let allThreads: CommentThread[];
    try {
      allThreads = await readCommentThreadsFn(session.page);
    } catch (error) {
      return {
        success: false,
        projectNameOrLink,
        navigationResult,
        paperContent,
        commentsContent: `Error reading comments: ${error}`,
        error: "Failed to read paper or comments correctly.",
      };
    }

    const commentsContent = formatCommentThreads(allThreads);
    const humanReviewerThreads = filterOutAiReviewer(allThreads);

    if (!isSuccessfulRead(paperContent)) {
      return {
        success: false,
        projectNameOrLink,
        navigationResult,
        paperContent,
        commentsContent,
        humanReviewerThreads,
        error: "Failed to read paper or comments correctly.",
      };
    }

    const agentResult = await agent.processReview(
      paperContent,
      commentsContent,
      humanReviewerThreads,
    );

    return {
      success: true,
      projectNameOrLink,
      navigationResult,
      paperContent,
      commentsContent,
      humanReviewerThreads,
      agentResult,
    };
  } finally {
    void cleanupBrowser(session).catch((error) => {
      console.warn(`[reviewPipeline] Browser cleanup failed after review response: ${String(error)}`);
    });
  }
}
