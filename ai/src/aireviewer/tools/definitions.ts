import { Type, type FunctionDeclaration } from "@google/genai";

export const toolDefinitions: FunctionDeclaration[] = [
  {
    name: "post_comment",
    description:
      "Post a comment on a specific line of the current paper. Use this to intervene on parts of the paper that need review.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        lineNumber: {
          type: Type.INTEGER,
          description: "The 1-indexed line number to comment on",
        },
        commentText: {
          type: Type.STRING,
          description: "The text of the comment to post",
        },
      },
      required: ["lineNumber", "commentText"],
    },
  },
  {
    name: "post_response_comment",
    description:
      "Post a reply to an existing comment thread specified by its comment index (1-based). Use this to respond to existing comments during your review.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        commentIndex: {
          type: Type.INTEGER,
          description: "The 1-indexed comment thread number to reply to",
        },
        responseText: {
          type: Type.STRING,
          description: "The text of the response",
        },
      },
      required: ["commentIndex", "responseText"],
    },
  },
];
