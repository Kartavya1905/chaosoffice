import type { AppEnv } from "@/lib/validation/env";
import { ChatCompletionsProvider } from "./chat-completions";
import { FailoverProvider } from "./failover";
import type { ModelProvider } from "./provider";

/** Kept between runs on the same server, so a stalled model is not asked first again. */
let gemini: { key: string; provider: ModelProvider } | null = null;

/**
 * Gemini when a key is set, otherwise a local Ollama model, otherwise none.
 * Replies are capped: a decision needs about 250 tokens, and a small model can
 * otherwise loop until it times out. Gemini counts its reasoning in the cap.
 */
export function createProvider(env: AppEnv): ModelProvider | null {
  const apiKey = env.GEMINI_API_KEY;
  const names = (env.GEMINI_MODEL ?? "").split(",").map((name) => name.trim()).filter(Boolean);
  if (apiKey && names.length) {
    const key = [apiKey, ...names].join();
    if (gemini?.key !== key) {
      const models = names.map(
        (name) =>
          new ChatCompletionsProvider(name, "https://generativelanguage.googleapis.com/v1beta/openai", apiKey, {
            reasoning_effort: "low",
            max_tokens: 4_096,
          }),
      );
      gemini = { key, provider: models.length > 1 ? new FailoverProvider(models) : models[0] };
    }
    return gemini.provider;
  }
  if (env.OLLAMA_MODEL)
    return new ChatCompletionsProvider(env.OLLAMA_MODEL, `${env.OLLAMA_BASE_URL}/v1`, "ollama", {
      max_tokens: 700,
    });
  return null;
}
