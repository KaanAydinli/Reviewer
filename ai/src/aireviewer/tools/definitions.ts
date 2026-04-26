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
      "Post a comment on a specific line of the current paper. Use this to intervene on parts of the paper that need review. The commentText MUST follow the strict template '[Review] <critique>. [Suggestion] <actionable fix>.' as specified in the system prompt.",
    input_schema: {
      type: "object",
      properties: {
        lineNumber: {
          type: "integer",
          description: "The 1-indexed line number to comment on",
        },
        commentText: {
          type: "string",
          description:
            "The text of the comment to post. MUST start with the literal '[Review] ' tag containing a concrete critique grounded in the paper, followed by ' [Suggestion] ' containing a concrete, actionable fix. Both tags are required, in this order, with the literal square brackets. Example: '[Review] Table 2 reports 89.1% but the abstract claims 92.4% on the same benchmark. [Suggestion] Reconcile the two numbers or add a sentence explaining the difference.'",
        },
      },
      required: ["lineNumber", "commentText"],
      additionalProperties: false,
    },
  },
  {
    name: "post_response_comment",
    description:
      "Post a reply to an existing comment thread specified by its comment index (1-based). Use this to respond to existing comments during your review. The responseText MUST follow the strict template '[Review] <critique or position>. [Suggestion] <actionable next step>.' as specified in the system prompt.",
    input_schema: {
      type: "object",
      properties: {
        commentIndex: {
          type: "integer",
          description: "The 1-indexed comment thread number to reply to",
        },
        responseText: {
          type: "string",
          description:
            "The text of the response. MUST start with the literal '[Review] ' tag containing your specific position on the prior thread (agreement, disagreement, refinement) grounded in concrete content, followed by ' [Suggestion] ' containing a concrete next step for the authors. Both tags are required, in this order, with the literal square brackets. Example: '[Review] I agree with Reviewer 1 that the ablation does not isolate the attention module. [Suggestion] Add an ablation removing only attention while keeping the residual path, and report it in Table 3.'",
        },
      },
      required: ["commentIndex", "responseText"],
      additionalProperties: false,
    },
  },
];
