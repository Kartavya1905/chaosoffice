/**
 * Measures all three strategies on every disruption and writes the results the
 * app displays. Safe to stop and restart: finished runs are kept while the
 * prompts, tools, shop and model are unchanged.
 *
 *   npm run benchmark                 every scenario, one trial
 *   npm run benchmark -- --trials 3   more trials for the AI strategies
 *   npm run benchmark -- --url https://chaosoffice.vercel.app
 *                                     measure a running copy, which must be this version
 *
 * A running copy may finish with fixed rules when its AI model stops answering.
 * Those runs say nothing about the model, so they are repeated and counted.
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
import {
  AGENT_ROLES,
  DISRUPTIONS,
  type Actor,
  type DisruptionKind,
  type RunRecord,
  type SimulationSession,
  type Strategy,
} from "@/types/domain";

const OUTPUT = "src/data/benchmark.json";
const EVIDENCE = "docs/evidence/runs";
const flag = process.argv.indexOf("--trials");
const trials = flag > 0 ? Number(process.argv[flag + 1]) : 1;

const urlFlag = process.argv.indexOf("--url");
const url = urlFlag > 0 ? process.argv[urlFlag + 1].replace(/\/$/, "") : null;

const parsed = parseEnv(process.env);
if (!parsed.ok) throw new Error(parsed.problems.join("\n"));
const provider = url ? null : createProvider(parsed.env);
if (!url && !provider) throw new Error("Set GEMINI_API_KEY and GEMINI_MODEL, or OLLAMA_MODEL, or pass --url");
const local = !url && !parsed.env.GEMINI_API_KEY;
const model: string = url ? (await (await fetch(`${url}/api/health`)).json()).model : provider!.model;

const actors: Actor[] = [...AGENT_ROLES, "solo"];
const fingerprint = createHash("sha256")
  .update(
    JSON.stringify([
      model,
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
  model,
  environment: url
    ? "Measured on the live app, on Google's free tier"
    : local
      ? `Local model on ${os.cpus()[0].model.trim()}`
      : "Gemini API",
  fingerprint,
  trials,
  results: previous?.fingerprint === fingerprint ? previous.results : [],
  repeated: previous?.fingerprint === fingerprint ? previous.repeated : 0,
};
const save = () => writeFileSync(OUTPUT, `${JSON.stringify(report, null, 2)}\n`);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
mkdirSync(EVIDENCE, { recursive: true });

// A slow local model gets more real time. Turn, call and token limits stay the same.
const limits = local
  ? { ...DEFAULT_LIMITS, maxDurationMs: 30 * 60_000, modelTimeoutMs: 240_000 }
  : { ...DEFAULT_LIMITS, maxDurationMs: 5 * 60_000 };

async function measureLive(scenario: DisruptionKind, strategy: Strategy): Promise<RunRecord> {
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    // Free models allow few requests a minute, so AI runs are spaced out.
    if (strategy !== "rules") await pause(45_000 * attempt);
    const response = await fetch(`${url}/api/runs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ strategy, disruptions: [scenario] }),
    });
    const text = await response.text();
    if (!response.ok) {
      console.log(`${scenario} ${strategy}: server answered ${response.status}, trying again`);
      await pause(60_000);
      continue;
    }
    const first = JSON.parse(text.slice(0, text.indexOf("\n"))) as { session: SimulationSession };
    const session: SimulationSession = await (await fetch(`${url}/api/sessions/${first.session.id}`)).json();
    const run = session.runs[0];
    if (run?.status === "finished" && !run.usedFallback) return run;
    console.log(`${scenario} ${strategy}: the AI model stopped answering, repeating`);
    report.repeated = (report.repeated ?? 0) + 1;
    save();
  }
  throw new Error(`${scenario} ${strategy} could not be measured`);
}

for (let trial = 1; trial <= trials; trial += 1)
  for (const scenario of DISRUPTIONS)
    for (const strategy of ["rules", "team", "solo"] as Strategy[]) {
      if (strategy === "rules" && trial > 1) continue; // Deterministic: one run is enough.
      if (report.results.some((r) => r.scenario === scenario && r.strategy === strategy && r.trial === trial)) continue;
      const run = url
        ? await measureLive(scenario, strategy)
        : await runBenchmark(scenario, strategy, provider, limits);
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
      save();
      writeFileSync(`${EVIDENCE}/${scenario}-${strategy}-${trial}.json`, `${JSON.stringify(run, null, 1)}\n`);
      const m = run.metrics!;
      console.log(`${scenario} ${strategy} #${trial}: ${run.outcome}, ${m.ordersRecovered}/${m.ordersTotal} orders, ${m.agentTurns} turns, ${m.tokens} tokens, ${Math.round(m.durationMs / 1000)} s`);
    }
