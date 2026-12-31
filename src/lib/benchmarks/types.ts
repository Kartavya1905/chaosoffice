import type { DisruptionKind, RunMetrics, RunOutcome, Strategy } from "@/types/domain";

export interface BenchmarkResult {
  scenario: DisruptionKind;
  strategy: Strategy;
  trial: number;
  outcome: RunOutcome;
  /** Why the run ended, in the orchestrator's words. */
  reason: string;
  metrics: RunMetrics;
  finishedAt: string;
}

export interface BenchmarkReport {
  model: string;
  environment: string;
  /** Changes whenever prompts, tools or the shop change, so stale results are not mixed in. */
  fingerprint: string;
  trials: number;
  results: BenchmarkResult[];
}
