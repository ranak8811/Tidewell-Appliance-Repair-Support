import OpenAI from "openai";
import type {
  ChatCompletionMessageParam,
  ChatCompletionTool,
} from "openai/resources/chat/completions";

let client: OpenAI | null = null;

function getOpenRouterClient(): OpenAI {
  if (client) return client;
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY environment variable is not set");
  }
  client = new OpenAI({
    apiKey,
    baseURL: "https://openrouter.ai/api/v1",
    defaultHeaders: {
      "HTTP-Referer": "https://tidewell-support.vercel.app",
      "X-Title": "Tidewell Appliance Repair Support",
    },
  });
  return client;
}

function getModelCandidates(): string[] {
  const primary =
    process.env.OPENROUTER_MODEL || "nvidia/nemotron-3.5-lightning:free";
  const fallbacks = [
    primary,
    "nvidia/nemotron-3.5-lightning:free",
    "google/gemma-4-31b-it:free",
    "z-ai/glm-5.3:free",
    "google/gemma-4-26b-a4b-it:free",
  ];
  return Array.from(new Set(fallbacks));
}

export async function callOpenRouterWithFallback(params: {
  messages: ChatCompletionMessageParam[];
  tools: ChatCompletionTool[];
  temperature?: number;
}) {
  const openai = getOpenRouterClient();
  const models = getModelCandidates();
  let lastError: unknown;

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await openai.chat.completions.create({
          model,
          messages: params.messages,
          tools: params.tools,
          tool_choice: "auto",
          temperature: params.temperature ?? 0.2,
        });
        return response;
      } catch (err: unknown) {
        lastError = err;
        const status = (err as { status?: number })?.status;
        // Retry briefly on 429 rate limits or 5xx transient errors
        if (status === 429 || (status && status >= 500)) {
          await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
          continue;
        }
        break;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("All OpenRouter models failed");
}
