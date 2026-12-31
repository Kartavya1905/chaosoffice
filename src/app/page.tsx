import { Dashboard } from "@/components/dashboard/Dashboard";
import benchmark from "@/data/benchmark.json";
import type { BenchmarkReport } from "@/lib/benchmarks/types";
import { createProvider } from "@/lib/providers";
import { parseEnv } from "@/lib/validation/env";

// The connected model is read from the running server, not fixed at build time.
export const dynamic = "force-dynamic";

export default function Home() {
  const parsed = parseEnv(process.env);
  const model = parsed.ok ? (createProvider(parsed.env)?.model ?? null) : null;
  return <Dashboard model={model} benchmark={benchmark as BenchmarkReport} />;
}
