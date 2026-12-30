import OpenAI from "openai";
import type {
  ChatCompletionMessageParam,
  ChatCompletionTool,
} from "openai/resources/chat/completions";

let client: OpenAI | null = null;
let cachedKey: string | null = null;

function resolveProviderConfig() {
  const apiKey =
    process.env.LLM_API_KEY ||
    process.env.GROQ_API_KEY ||
    process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Missing LLM_API_KEY, GROQ_API_KEY, or OPENROUTER_API_KEY environment variable"
    );
  }

  const baseURL =
    process.env.LLM_BASE_URL ||
    (apiKey.startsWith("gsk_")
      ? "https://api.groq.com/openai/v1"
      : "https://openrouter.ai/api/v1");

  return { apiKey, baseURL };
}

function getLlmClient(): { openai: OpenAI; baseURL: string } {
  const { apiKey, baseURL } = resolveProviderConfig();
  if (client && cachedKey === `${baseURL}:${apiKey}`) {
    return { openai: client, baseURL };
  }
  client = new OpenAI({
    apiKey,
    baseURL,
    defaultHeaders: baseURL.includes("openrouter.ai")
      ? {
          "HTTP-Referer": "https://tidewell-appliance-repair-support.vercel.app",
          "X-Title": "Tidewell Appliance Repair Support",
        }
      : undefined,
  });
  cachedKey = `${baseURL}:${apiKey}`;
  return { openai: client, baseURL };
}

function getModelCandidates(baseURL: string): string[] {
  const isGroq = baseURL.includes("groq.com");
  const primary =
    process.env.LLM_MODEL ||
    (isGroq ? "openai/gpt-oss-120b" : process.env.OPENROUTER_MODEL) ||
    (isGroq ? "openai/gpt-oss-120b" : "nvidia/nemotron-3.5-lightning:free");

  const fallbacks = isGroq
    ? [primary, "openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"]
    : [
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
  const { openai, baseURL } = getLlmClient();
  const models = getModelCandidates(baseURL);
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
        const msg = err instanceof Error ? err.message : String(err);
        // Account-level daily free quota cannot be bypassed by retrying other free models
        if (msg.includes("free-models-per-day")) {
          throw err;
        }
        const status = (err as { status?: number; headers?: { get?: (k: string) => string | null } })?.status;
        if (status === 429 || (status && status >= 500)) {
          const retryAfter = (err as { headers?: { get?: (k: string) => string | null } })?.headers?.get?.("retry-after");
          const waitMs = retryAfter ? Math.min(Number(retryAfter) * 1000, 10000) : 2500 * (attempt + 1);
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }
        break;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("All configured LLM models failed");
}
