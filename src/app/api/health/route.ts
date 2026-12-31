import { buildHealthReport } from "@/lib/telemetry/health";
import { parseEnv } from "@/lib/validation/env";

// Evaluated on every request, never at build time.
export const dynamic = "force-dynamic";

export function GET() {
  const report = buildHealthReport(process.env);
  if (report.status !== "ok") {
    // Details stay in the server log; the public response only says "misconfigured".
    const result = parseEnv(process.env);
    if (!result.ok) console.error("Invalid environment:", result.problems);
  }
  return Response.json(report, {
    status: report.status === "ok" ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
