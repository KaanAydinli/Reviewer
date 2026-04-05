import { GoogleGenAI, type Tool } from "@google/genai";
import { tools as toolDefinitions } from "../tools/index.js";
import { SYSTEM_PROMPT } from "./systemprompt.js";

type ToolExecutor = (name: string, args: string | undefined) => Promise<string>;

interface LlmFunctionCall {
  name?: string;
  args?: Record<string, unknown>;
}

interface ChatResponse {
  text?: string;
  functionCalls?: LlmFunctionCall[];
}

interface ChatSession {
  sendMessage(payload: { message: unknown }): Promise<ChatResponse>;
}

interface OverleafAgentOptions {
  chatSession?: ChatSession;
  toolExecutor?: ToolExecutor;
  model?: string;
}

export interface AgentReviewResult {
  toolCallCount: number;
  finalText: string;
}

export class OverleafAgent {
  private ai: GoogleGenAI;
  private chatSession: ChatSession;
  private readonly toolExecutor: ToolExecutor;

  constructor(options: OverleafAgentOptions = {}) {
    this.toolExecutor =
      options.toolExecutor ??
      (async () => "Error: Tool executor is not configured for this session.");

    if (options.chatSession) {
      this.ai = {} as GoogleGenAI;
      this.chatSession = options.chatSession;
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is missing in environment.");
    }

    this.ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const geminiTools: Tool[] = [
      {
        functionDeclarations: toolDefinitions,
      },
    ];

    const model = options.model || process.env.GEMINI_MODEL || "gemini-2.5-flash";

    this.chatSession = this.ai.chats.create({
      model,
      config: {
        tools: geminiTools,
        systemInstruction: SYSTEM_PROMPT,
      },
    });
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

    let response = await this.chatSession.sendMessage({ message: instruction });
    let toolCallCount = 0;
    let finalText = response.text ?? "";

    while (response.functionCalls && response.functionCalls.length > 0) {
      const calls = response.functionCalls;
      const functionResponses: Array<{
        functionResponse: {
          name: string;
          response: { result: string };
        };
      }> = [];

      for (const call of calls) {
        const callName = call.name;
        if (!callName) {
          continue;
        }

        toolCallCount += 1;

        const argsStr = call.args ? JSON.stringify(call.args) : undefined;
        const resultData = await this.toolExecutor(callName, argsStr);

        functionResponses.push({
          functionResponse: {
            name: callName,
            response: { result: resultData },
          },
        });
      }

      response = await this.chatSession.sendMessage({
        message: functionResponses,
      });

      if (response.text) {
        finalText = response.text;
      }
    }

    return {
      toolCallCount,
      finalText,
    };
  }
}
