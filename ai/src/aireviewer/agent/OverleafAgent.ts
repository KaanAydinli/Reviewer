import Anthropic from "@anthropic-ai/sdk";
import { tools as toolDefinitions } from "../tools/index.js";
import { SYSTEM_PROMPT } from "./systemprompt.js";

type ToolExecutor = (name: string, args: string | undefined) => Promise<string>;

interface ClaudeContentBlock {
  type: string;
  id?: string;
  name?: string;
  text?: string;
  input?: unknown;
}

interface OverleafAgentOptions {
  client?: Anthropic;
  toolExecutor?: ToolExecutor;
  model?: string;
}

export interface AgentReviewResult {
  toolCallCount: number;
  finalText: string;
}

export class OverleafAgent {
  private readonly client: Anthropic;
  private readonly model: string;
  private readonly toolExecutor: ToolExecutor;

  constructor(options: OverleafAgentOptions = {}) {
    this.toolExecutor =
      options.toolExecutor ??
      (async () => "Error: Tool executor is not configured for this session.");

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!options.client && !apiKey) {
      throw new Error("ANTHROPIC_API_KEY is missing in environment.");
    }

    this.client = options.client ?? new Anthropic({ apiKey });
    this.model =
      options.model ??
      process.env.CLAUDE_MODEL ??
      process.env.ANTHROPIC_MODEL ??
      "claude-sonnet-4-5";
  }

  async processReview(
    paperText: string,
    commentsText: string,
  ): Promise<AgentReviewResult> {
    const instruction = `Please review the following paper and its comments. Intervene only if very necessary.

=== PAPER CONTENT ===
${paperText}

=== EXISTING COMMENTS ===
${commentsText}`;

    const messages: unknown[] = [{ role: "user", content: instruction }];
    let toolCallCount = 0;
    let finalText = "";

    while (true) {
      const response = await this.client.messages.create({
        model: this.model,
        max_tokens: 1200,
        system: SYSTEM_PROMPT,
        tools: toolDefinitions as any,
        messages: messages as Anthropic.MessageParam[],
      });

      const blocks = response.content as ClaudeContentBlock[];
      const responseText = blocks
        .filter((block) => block.type === "text" && typeof block.text === "string")
        .map((block) => block.text as string)
        .join("\n")
        .trim();

      if (responseText) {
        finalText = responseText;
      }

      const toolUses = blocks.filter(
        (block) =>
          block.type === "tool_use" &&
          typeof block.id === "string" &&
          typeof block.name === "string",
      );
      if (toolUses.length === 0) {
        break;
      }

      toolCallCount += toolUses.length;
      messages.push({ role: "assistant", content: response.content });

      const toolResults: Array<{
        type: "tool_result";
        tool_use_id: string;
        content: string;
        is_error?: boolean;
      }> = [];

      for (const toolUse of toolUses) {
        let resultData: string;

        try {
          const argsStr = toolUse.input ? JSON.stringify(toolUse.input) : undefined;
          resultData = await this.toolExecutor(toolUse.name as string, argsStr);
        } catch (error) {
          resultData = `Error executing ${toolUse.name as string}: ${String(error)}`;

          toolResults.push({
            type: "tool_result",
            tool_use_id: toolUse.id as string,
            content: resultData,
            is_error: true,
          });

          continue;
        }

        toolResults.push({
          type: "tool_result",
          tool_use_id: toolUse.id as string,
          content: resultData,
        });
      }

      messages.push({ role: "user", content: toolResults });
    }

    return {
      toolCallCount,
      finalText,
    };
  }
}
