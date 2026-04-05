import { toolDefinitions } from "./definitions.js";
import type { Page } from "playwright";
import { postComment } from "./postComment.js";
import { postResponseComment } from "./postResponseComment.js";

export const tools = toolDefinitions;

interface PostCommentArgs {
  lineNumber: number;
  commentText: string;
}

interface PostResponseCommentArgs {
  commentIndex: number;
  responseText: string;
}

function parseArgs(args: string | undefined): Record<string, unknown> {
  if (!args) return {};

  try {
    const parsed: unknown = JSON.parse(args);
    if (typeof parsed === "object" && parsed !== null) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return {};
  }

  return {};
}

function toPostCommentArgs(parsed: Record<string, unknown>): PostCommentArgs {
  return {
    lineNumber: Number(parsed.lineNumber),
    commentText: String(parsed.commentText ?? ""),
  };
}

function toPostResponseCommentArgs(
  parsed: Record<string, unknown>,
): PostResponseCommentArgs {
  return {
    commentIndex: Number(parsed.commentIndex),
    responseText: String(parsed.responseText ?? ""),
  };
}

export const executeTool = async (
  page: Page,
  name: string,
  args: string | undefined,
): Promise<string> => {
  const parsed = parseArgs(args);

  switch (name) {
    case "post_comment": {
      const params = toPostCommentArgs(parsed);
      return await postComment(page, params.lineNumber, params.commentText);
    }
    case "post_response_comment": {
      const params = toPostResponseCommentArgs(parsed);
      return await postResponseComment(page, params.commentIndex, params.responseText);
    }
    default:
      return `Error: Unknown function ${name}`;
  }
};

export function createToolExecutor(page: Page) {
  return async (name: string, args: string | undefined): Promise<string> =>
    executeTool(page, name, args);
}
