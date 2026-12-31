/** Runs one real recovery in the terminal: npm run probe -- <disruption> <team|solo|rules> */
import { createProvider } from "@/lib/providers";
import { runRecovery } from "@/lib/orchestration/orchestrator";
import { DEFAULT_LIMITS } from "@/lib/orchestration/context";
import { disrupt } from "@/lib/simulation/disruptions";
import { createInitialState } from "@/lib/simulation/seed";
import { parseEnv } from "@/lib/validation/env";
import { DISRUPTIONS, type DisruptionKind, type Strategy } from "@/types/domain";

const kind = (process.argv[2] ?? "supplier_cancellation") as DisruptionKind;
const strategy = (process.argv[3] ?? "team") as Strategy;
if (!DISRUPTIONS.includes(kind)) throw new Error(`Choose one of: ${DISRUPTIONS.join(", ")}`);

const parsed = parseEnv(process.env);
if (!parsed.ok) throw new Error(parsed.problems.join("\n"));
const state = createInitialState();
const incident = disrupt(state, [kind]);
const now = new Date().toISOString();

await runRecovery({
  session: { id: crypto.randomUUID(), version: 1, createdAt: now, updatedAt: now, state, incident, runs: [] },
  incident,
  strategy,
  provider: createProvider(parsed.env),
  limits: { ...DEFAULT_LIMITS, maxDurationMs: 1_500_000, modelTimeoutMs: 150_000 },
  allowFallback: false,
  onEvent: ({ seq, at, ...event }) => console.log(`${seq} ${(at / 1000).toFixed(1)}s ${JSON.stringify(event).slice(0, 420)}`),
});
