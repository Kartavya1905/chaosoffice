import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/health/route";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/health", () => {
  it("reports ok and what is configured, without leaking values", async () => {
    vi.stubEnv("GEMINI_API_KEY", "super-secret");
    vi.stubEnv("GEMINI_MODEL", "some-model");
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SECRET_KEY", "");

    const response = GET();
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(JSON.parse(text)).toMatchObject({
      service: "chaosoffice",
      status: "ok",
      model: "some-model",
      storage: "local files",
    });
    expect(text).not.toContain("super-secret");
  });

  it("returns 503 when the environment is invalid", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("MAX_AGENT_STEPS", "not-a-number");

    const response = GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ status: "misconfigured" });
  });
});
