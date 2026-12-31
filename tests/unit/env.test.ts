import { readFileSync } from "node:fs";
import { parseEnv as parseDotenv } from "node:util";
import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/validation/env";

describe("parseEnv", () => {
  it("applies safe defaults when nothing is set", () => {
    const result = parseEnv({});
    expect(result).toMatchObject({
      ok: true,
      env: { APP_ENV: "development", MAX_AGENT_STEPS: 24, MAX_TOOL_RETRIES: 2 },
    });
  });

  it("accepts .env.example as shipped, with no secret filled in", () => {
    const example = parseDotenv(readFileSync(".env.example", "utf8"));
    const result = parseEnv(example);
    expect(result.ok).toBe(true);
    for (const name of ["GEMINI_API_KEY", "SUPABASE_URL", "SUPABASE_SECRET_KEY"]) {
      expect(example[name]).toBe("");
    }
  });

  it.each(["0", "-1", "abc", "1.5", "100000"])(
    "rejects the step limit %s",
    (value) => {
      expect(parseEnv({ MAX_AGENT_STEPS: value }).ok).toBe(false);
    },
  );

  it("rejects half-configured Supabase credentials", () => {
    expect(parseEnv({ SUPABASE_URL: "https://x.supabase.co" }).ok).toBe(false);
    expect(parseEnv({ SUPABASE_SECRET_KEY: "k" }).ok).toBe(false);
  });

  it("never repeats a value in its problem messages", () => {
    const result = parseEnv({
      SUPABASE_URL: "leaky-value",
      SUPABASE_SECRET_KEY: "leaky-value",
      APP_ENV: "leaky-value",
    });
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain("leaky-value");
  });
});
