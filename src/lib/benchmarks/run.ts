import type { DisruptionKind, RunRecord, SimulationSession, Strategy } from "@/types/domain";
import type { RunLimits } from "@/lib/orchestration/context";
import { runRecovery } from "@/lib/orchestration/orchestrator";
import type { ModelProvider } from "@/lib/providers/provider";
import { disrupt } from "@/lib/simulation/disruptions";
import { createInitialState } from "@/lib/simulation/seed";

/**
 * One benchmark run. Every strategy gets a fresh copy of the same shop and the
 * same disruption. Fallback is off: a failed model counts against the model.
 */
export async function runBenchmark(
  scenario: DisruptionKind,
  strategy: Strategy,
  provider: ModelProvider | null,
  limits: RunLimits,
): Promise<RunRecord> {
  const state = createInitialState();
  const incident = disrupt(state, [scenario]);
  const now = new Date().toISOString();
  const session: SimulationSession = {
    id: crypto.randomUUID(),
    version: 1,
    createdAt: now,
    updatedAt: now,
    state,
    incident,
    runs: [],
  };
  return runRecovery({ session, incident, strategy, provider, limits, allowFallback: false });
}
