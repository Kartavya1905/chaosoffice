import { z } from "zod";

/** Blank values in a copied .env file mean "not set", not "set to empty". */
const optionalText = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().trim().optional(),
);

/** A positive whole number with a default and a hard upper bound. */
const limit = (fallback: number, max: number) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.coerce.number().int().positive().max(max).default(fallback),
  );

const envSchema = z
  .object({
    APP_ENV: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.enum(["development", "test", "production"]).default("development"),
    ),

    GEMINI_API_KEY: optionalText,
    GEMINI_MODEL: optionalText,
    OLLAMA_MODEL: optionalText,
    OLLAMA_BASE_URL: optionalText.pipe(z.url().default("http://127.0.0.1:11434")),

    SUPABASE_URL: optionalText.pipe(z.url().optional()),
    SUPABASE_SECRET_KEY: optionalText,
    /** Set by Vercel when a Blob store is connected. */
    BLOB_STORE_ID: optionalText,
    BLOB_READ_WRITE_TOKEN: optionalText,
    VERCEL: optionalText,

    MAX_AGENT_STEPS: limit(24, 100),
    MAX_RUN_DURATION_MS: limit(120_000, 280_000),
    MAX_TOOL_RETRIES: limit(2, 5),
    MODEL_TIMEOUT_MS: limit(20_000, 60_000),
    MAX_MODEL_CALLS_PER_RUN: limit(30, 100),
    MAX_TOKENS_PER_RUN: limit(90_000, 500_000),
  })
  .refine((env) => Boolean(env.SUPABASE_URL) === Boolean(env.SUPABASE_SECRET_KEY), {
    path: ["SUPABASE_URL"],
    message: "SUPABASE_URL and SUPABASE_SECRET_KEY must be set together",
  });

export type AppEnv = z.infer<typeof envSchema>;

export type EnvResult =
  | { ok: true; env: AppEnv }
  | { ok: false; problems: string[] };

/**
 * Validates environment variables. Problems name the variable and the rule it
 * broke, never its value, so they are safe to log.
 */
export function parseEnv(source: Record<string, string | undefined>): EnvResult {
  const result = envSchema.safeParse(source);
  if (result.success) return { ok: true, env: result.data };
  return {
    ok: false,
    problems: result.error.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`,
    ),
  };
}
