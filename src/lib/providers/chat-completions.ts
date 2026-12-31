import { z } from "zod";
import { ModelError, type ModelProvider, type ModelReply, type ModelRequest } from "./provider";

const replySchema = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string().nullish() }) }))
    .min(1),
  usage: z.object({ total_tokens: z.number() }).nullish(),
});

/** Gemini states its wait in the body; other services use the header. */
function retryDelay(response: Response, body: string): number | undefined {
  const seconds =
    Number(response.headers.get("retry-after")) ||
    Number(/"retryDelay":\s*"([\d.]+)s"/.exec(body)?.[1]);
  return seconds > 0 ? Math.ceil(seconds * 1000) : undefined;
}

/**
 * One client for every service that speaks the chat-completions protocol with
 * JSON Schema output. Gemini and Ollama both do.
 */
export class ChatCompletionsProvider implements ModelProvider {
  constructor(
    readonly model: string,
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly extra: Record<string, unknown> = {},
  ) {}

  async complete(request: ModelRequest): Promise<ModelReply> {
    let response: Response;
    let body: string;
    try {
      response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        cache: "no-store",
        signal: AbortSignal.timeout(request.timeoutMs),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.2,
          messages: [
            { role: "system", content: request.system },
            { role: "user", content: request.user },
          ],
          response_format: {
            type: "json_schema",
            json_schema: { name: request.schemaName, schema: request.schema },
          },
          ...this.extra,
        }),
      });
      body = await response.text();
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError")
        throw new ModelError("timeout", `The model did not answer within ${request.timeoutMs / 1000} s`);
      throw new ModelError("unavailable", "The model service could not be reached");
    }

    // Provider error bodies can echo request details, so only the status is kept.
    if (response.status === 429 && /PerDay/i.test(body))
      throw new ModelError("quota", "The free allowance for today is used up");
    if (response.status === 429)
      throw new ModelError("rate_limit", "The model's rate limit was reached", retryDelay(response, body));
    if (response.status === 401 || response.status === 403 || /API_KEY_INVALID|API key not valid/i.test(response.ok ? "" : body))
      throw new ModelError("auth", "The model service refused the credentials");
    if (response.status === 400 || response.status === 404)
      throw new ModelError("config", `The model cannot be used (answer ${response.status})`);
    if (response.status === 503)
      throw new ModelError("unavailable", "The model is overloaded");
    if (!response.ok)
      throw new ModelError("unavailable", `The model service answered ${response.status}`);

    const parsed = replySchema.safeParse(safeJson(body));
    const text = parsed.success ? parsed.data.choices[0].message.content : null;
    if (!parsed.success || !text)
      throw new ModelError("invalid_output", "The model returned an empty reply");
    return { text, tokens: parsed.data.usage?.total_tokens ?? 0 };
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
