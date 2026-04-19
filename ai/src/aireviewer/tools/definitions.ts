interface JsonSchemaProperty {
  type: "string" | "integer";
  description: string;
}

interface JsonSchemaObject {
  type: "object";
  properties: Record<string, JsonSchemaProperty>;
  required: string[];
  additionalProperties?: boolean;
}

export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: JsonSchemaObject;
}

export const toolDefinitions: ToolDefinition[] = [
  {
    name: "post_comment",
    description:
      "Post a comment on a specific line of the current paper. Use this to intervene on parts of the paper that need review.",
    input_schema: {
      type: "object",
      properties: {
        lineNumber: {
          type: "integer",
          description: "The 1-indexed line number to comment on",
        },
        commentText: {
          type: "string",
          description: "The text of the comment to post",
        },
      },
      required: ["lineNumber", "commentText"],
      additionalProperties: false,
    },
  },
  {
    name: "post_response_comment",
    description:
      "Post a reply to an existing comment thread specified by its comment index (1-based). Use this to respond to existing comments during your review.",
    input_schema: {
      type: "object",
      properties: {
        commentIndex: {
          type: "integer",
          description: "The 1-indexed comment thread number to reply to",
        },
        responseText: {
          type: "string",
          description: "The text of the response",
        },
      },
      required: ["commentIndex", "responseText"],
      additionalProperties: false,
    },
  },
];
