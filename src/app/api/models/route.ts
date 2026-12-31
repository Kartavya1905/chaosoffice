import { parseEnv } from "@/lib/validation/env";

export const dynamic = "force-dynamic";

const CACHE_MS = 10 * 60_000;
let cached: { at: number; body: unknown } | null = null;

/**
 * Which configured AI models the provider really offers. It reads the
 * provider's own list, which costs no generation quota, and is cached so
 * visitors cannot use it to flood the provider.
 */
export async function GET() {
  if (cached && Date.now() - cached.at < CACHE_MS) return Response.json(cached.body);
  const parsed = parseEnv(process.env);
  if (!parsed.ok) return Response.json({ error: "The server is not configured correctly." }, { status: 503 });
  const { env } = parsed;
  const gemini = Boolean(env.GEMINI_API_KEY && env.GEMINI_MODEL);
  const configured = gemini ? env.GEMINI_MODEL!.split(",").map((m) => m.trim()).filter(Boolean) : env.OLLAMA_MODEL ? [env.OLLAMA_MODEL] : [];
  const base = gemini ? "https://generativelanguage.googleapis.com/v1beta/openai" : `${env.OLLAMA_BASE_URL}/v1`;
  let offered: Set<string> | null = null;
  if (configured.length)
    try {
      const response = await fetch(`${base}/models`, {
        cache: "no-store",
        headers: gemini ? { Authorization: `Bearer ${env.GEMINI_API_KEY}` } : {},
        signal: AbortSignal.timeout(8_000),
      });
      const list = (await response.json()) as { data?: { id: string }[] };
      if (response.ok && list.data) offered = new Set(list.data.map((m) => m.id.replace(/^models\//, "")));
    } catch {}
  const body = {
    provider: gemini ? "Google Gemini" : configured.length ? "Ollama" : null,
    /** `null` means the provider's list could not be read. */
    models: configured.map((name, i) => ({ name, role: i ? "backup" : "first choice", offered: offered && offered.has(name) })),
    checkedAt: new Date().toISOString(),
  };
  if (offered) cached = { at: Date.now(), body };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
