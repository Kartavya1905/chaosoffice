import packageJson from "../../../package.json";
import { createProvider } from "@/lib/providers";
import { getStore } from "@/lib/state";
import { parseEnv } from "@/lib/validation/env";

export interface HealthReport {
  service: "chaosoffice";
  status: "ok" | "misconfigured";
  version: string;
  timestamp: string;
  /** What is configured. This does not prove that the services answer. */
  model: string | null;
  storage: string | null;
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
    timestamp: now.toISOString(),
    model: result.ok ? (createProvider(result.env)?.model ?? null) : null,
    storage: result.ok ? getStore(result.env).name : null,
  };
}
