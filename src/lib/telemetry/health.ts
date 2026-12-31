import packageJson from "../../../package.json";
import { parseEnv } from "@/lib/validation/env";

export interface HealthReport {
  service: "chaosoffice";
  status: "ok" | "misconfigured";
  version: string;
  milestone: "M01";
  timestamp: string;
  /** Whether credentials are present. This does not prove that they work. */
  configured: { model: boolean; database: boolean };
}

/** Reports what is configured without revealing any value. */
export function buildHealthReport(
  source: Record<string, string | undefined>,
  now: Date = new Date(),
): HealthReport {
  const result = parseEnv(source);
  return {
    service: "chaosoffice",
    status: result.ok ? "ok" : "misconfigured",
    version: packageJson.version,
    milestone: "M01",
    timestamp: now.toISOString(),
    configured: {
      model:
        result.ok &&
        Boolean(result.env.GEMINI_API_KEY && result.env.GEMINI_MODEL),
      database: result.ok && Boolean(result.env.SUPABASE_URL),
    },
  };
}
