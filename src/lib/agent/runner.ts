import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { callOpenRouterWithFallback } from "./openrouter";
import { buildSystemPrompt } from "./prompt";
import { AGENT_TOOLS, dispatchToolCall } from "./tools";

export interface AgentMessage {
  role: "user" | "assistant";
  content: string;
}

export async function runAgentTurn(params: {
  history: AgentMessage[];
  conversationId?: string;
}): Promise<{
  reply: string;
  handedOver: boolean;
  toolsUsed: string[];
}> {
  const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: buildSystemPrompt() },
    ...params.history.map((m) => ({
      role: m.role,
      content: m.content,
    })),
  ];

  let handedOver = false;
  const toolsUsed: string[] = [];

  for (let step = 0; step < 6; step++) {
    const completion = await callOpenRouterWithFallback({
      messages,
      tools: AGENT_TOOLS,
    });

    const choice = completion.choices[0]?.message;
    if (!choice) {
      throw new Error("Empty response from OpenRouter");
    }

    if (!choice.tool_calls || choice.tool_calls.length === 0) {
      return {
        reply:
          choice.content?.trim() ||
          "I'm sorry, I couldn't generate a response. Please contact our office at (555) 010-0100.",
        handedOver,
        toolsUsed,
      };
    }

    messages.push({
      role: "assistant",
      content: choice.content ?? null,
      tool_calls: choice.tool_calls,
    });

    for (const tc of choice.tool_calls) {
      if (tc.type !== "function") continue;
      toolsUsed.push(tc.function.name);
      const { result, handedOver: toolHandedOver } = await dispatchToolCall(
        tc.function.name,
        tc.function.arguments,
        params.conversationId
      );
      if (toolHandedOver) handedOver = true;

      messages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: JSON.stringify(result),
      });
    }
  }

  return {
    reply:
      "I'm sorry, I ran into a limit processing that request. Let me pass you to Lena in our office at (555) 010-0100.",
    handedOver: true,
    toolsUsed,
  };
}
