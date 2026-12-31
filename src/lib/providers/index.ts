import type { AppEnv } from "@/lib/validation/env";
import { ChatCompletionsProvider } from "./chat-completions";
import type { ModelProvider } from "./provider";

/**
 * Gemini when a key is set, otherwise a local Ollama model, otherwise none.
 * Replies are capped: a decision needs about 250 tokens, and a small model can
 * otherwise loop until it times out. Gemini counts its reasoning in the cap.
 */
export function createProvider(env: AppEnv): ModelProvider | null {
  if (env.GEMINI_API_KEY && env.GEMINI_MODEL)
    return new ChatCompletionsProvider(
      env.GEMINI_MODEL,
      "https://generativelanguage.googleapis.com/v1beta/openai",
      env.GEMINI_API_KEY,
      { reasoning_effort: "low", max_tokens: 4_096 },
    );
  if (env.OLLAMA_MODEL)
    return new ChatCompletionsProvider(env.OLLAMA_MODEL, `${env.OLLAMA_BASE_URL}/v1`, "ollama", {
      max_tokens: 700,
    });
  return null;
}
