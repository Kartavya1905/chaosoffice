/**
 * Measures all three strategies on every disruption and writes the results the
 * app displays. Safe to stop and restart: finished runs are kept while the
 * prompts, tools, shop and model are unchanged.
 *
 *   npm run benchmark                 every scenario, one trial
 *   npm run benchmark -- --trials 3   more trials for the AI strategies
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import { decisionJsonSchema } from "@/lib/agents/decision";
import { systemPrompt, userPrompt } from "@/lib/agents/prompt";
import { runBenchmark } from "@/lib/benchmarks/run";
import type { BenchmarkReport } from "@/lib/benchmarks/types";
import { DEFAULT_LIMITS } from "@/lib/orchestration/context";
import { createProvider } from "@/lib/providers";
import { disrupt } from "@/lib/simulation/disruptions";
import { createInitialState } from "@/lib/simulation/seed";
import { parseEnv } from "@/lib/validation/env";
import { AGENT_ROLES, DISRUPTIONS, type Actor, type Strategy } from "@/types/domain";

const OUTPUT = "src/data/benchmark.json";
const EVIDENCE = "docs/evidence/runs";
const flag = process.argv.indexOf("--trials");
const trials = flag > 0 ? Number(process.argv[flag + 1]) : 1;

const parsed = parseEnv(process.env);
if (!parsed.ok) throw new Error(parsed.problems.join("\n"));
const provider = createProvider(parsed.env);
if (!provider) throw new Error("Set GEMINI_API_KEY and GEMINI_MODEL, or OLLAMA_MODEL");
const local = !parsed.env.GEMINI_API_KEY;

const actors: Actor[] = [...AGENT_ROLES, "solo"];
const fingerprint = createHash("sha256")
  .update(
    JSON.stringify([
      provider.model,
      actors.map((a) => [
        systemPrompt(a),
        decisionJsonSchema(a),
        DISRUPTIONS.map((kind) => {
          const state = createInitialState();
          const { effects } = disrupt(state, [kind]);
          return userPrompt({ state, actor: a, incident: effects, memory: [], handoff: null, task: "" });
        }),
      ]),
    ]),
  )
  .digest("hex")
  .slice(0, 12);

const previous: BenchmarkReport | null = existsSync(OUTPUT) ? JSON.parse(readFileSync(OUTPUT, "utf8")) : null;
const report: BenchmarkReport = {
  model: provider.model,
  environment: local ? `Local model on ${os.cpus()[0].model.trim()}` : "Gemini API",
  fingerprint,
  trials,
  results: previous?.fingerprint === fingerprint ? previous.results : [],
};
mkdirSync(EVIDENCE, { recursive: true });

// A slow local model gets more real time. Turn, call and token limits stay the same.
const limits = local
  ? { ...DEFAULT_LIMITS, maxDurationMs: 30 * 60_000, modelTimeoutMs: 240_000 }
  : { ...DEFAULT_LIMITS, maxDurationMs: 5 * 60_000 };

for (let trial = 1; trial <= trials; trial += 1)
  for (const scenario of DISRUPTIONS)
    for (const strategy of ["rules", "team", "solo"] as Strategy[]) {
      if (strategy === "rules" && trial > 1) continue; // Deterministic: one run is enough.
      if (report.results.some((r) => r.scenario === scenario && r.strategy === strategy && r.trial === trial)) continue;
      const run = await runBenchmark(scenario, strategy, provider, limits);
      const last = run.events.at(-1);
      report.results.push({
        scenario,
        strategy,
        trial,
        outcome: run.outcome!,
        reason: last?.type === "run_finished" ? last.reason : "",
        metrics: run.metrics!,
        finishedAt: new Date().toISOString(),
      });
      writeFileSync(OUTPUT, `${JSON.stringify(report, null, 2)}\n`);
      writeFileSync(`${EVIDENCE}/${scenario}-${strategy}-${trial}.json`, `${JSON.stringify(run, null, 1)}\n`);
      const m = run.metrics!;
      console.log(`${scenario} ${strategy} #${trial}: ${run.outcome}, ${m.ordersRecovered}/${m.ordersTotal} orders, ${m.agentTurns} turns, ${m.tokens} tokens, ${Math.round(m.durationMs / 1000)} s`);
    }
