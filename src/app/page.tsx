import { App } from "@/components/App";
import benchmark from "@/data/benchmark.json";
import type { BenchmarkReport } from "@/lib/benchmarks/types";
import { VIEW_MODES, type ViewMode } from "@/lib/immersive/settings";
import { createProvider } from "@/lib/providers";
import { parseEnv } from "@/lib/validation/env";

// The connected model is read from the running server, not fixed at build time.
export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const address = await searchParams;
  const asked = VIEW_MODES.find((mode) => mode === address.view);
  // Links to a saved run were shared before the 3D office existed, so they still open the dashboard.
  const view: ViewMode | null = asked ?? (address.session || address.recording ? "classic" : null);
  const parsed = parseEnv(process.env);
  const model = parsed.ok ? (createProvider(parsed.env)?.model ?? null) : null;
  return <App model={model} benchmark={benchmark as BenchmarkReport} view={view} />;
}
