import { after } from "next/server";
import { interpretDisruption } from "@/lib/agents/interpret";
import { runRecovery } from "@/lib/orchestration/orchestrator";
import { createProvider } from "@/lib/providers";
import { ModelError } from "@/lib/providers/provider";
import { disrupt } from "@/lib/simulation/disruptions";
import { createInitialState } from "@/lib/simulation/seed";
import { getStore } from "@/lib/state";
import { TOOLS } from "@/lib/tools/registry";
import { parseEnv } from "@/lib/validation/env";
import { RateLimiter } from "@/lib/validation/rate-limit";
import { runRequestSchema } from "@/lib/validation/run-request";
import type { SimulationSession } from "@/types/domain";
import type { StreamMessage } from "@/types/stream";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const limiter = new RateLimiter(12, 5 * 60_000);
/** AI runs share one free daily quota, so all visitors together are limited too. */
const aiPerVisitor = new RateLimiter(8, 5 * 60_000);
const aiForEveryone = new RateLimiter(30, 60 * 60_000);
const MAX_AI_RUNS_AT_ONCE = 3;
let aiRunning = 0;
const MAX_BODY_BYTES = 4_000;
const mutating = new Set(TOOLS.filter((t) => t.mutates).map((t) => t.name));

const fail = (status: number, message: string, headers?: HeadersInit) =>
  Response.json({ error: message }, { status, headers });

/** Opens a fresh shop, disrupts it, and streams the recovery as it happens. */
/** Progress is saved this often, and always at the end. Free storage has a write quota. */
const SAVE_INTERVAL_MS = 15_000;

export async function POST(request: Request) {
  // Other sites must not be able to spend this server's model quota.
  if (request.headers.get("sec-fetch-site") === "cross-site")
    return fail(403, "Runs can only be started from this site.");

  const parsedEnv = parseEnv(process.env);
  if (!parsedEnv.ok) return fail(503, "The server is not configured correctly.");
  const { env } = parsedEnv;

  const client = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const retryAfter = limiter.take(client);
  if (retryAfter)
    return fail(429, `Too many runs. Try again in ${retryAfter} seconds.`, { "Retry-After": String(retryAfter) });

  const body = await request.text();
  if (body.length > MAX_BODY_BYTES) return fail(413, "The request is too large.");
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return fail(400, "The request is not valid JSON.");
  }
  const parsed = runRequestSchema.safeParse(json);
  if (!parsed.success) return fail(400, "Choose or describe at least one disruption.");
  const { strategy, custom } = parsed.data;

  const provider = createProvider(env);
  if (strategy !== "rules" && !provider)
    return fail(503, "No AI model is connected to this server. Fixed rules still work.");

  if (custom && !provider) return fail(503, "Describing your own disruption needs an AI model.");

  const usesAi = strategy !== "rules" || Boolean(custom);
  if (usesAi) {
    if (aiRunning >= MAX_AI_RUNS_AT_ONCE)
      return fail(429, "Several AI runs are going on right now. Try again in half a minute, or watch a recorded AI run.", { "Retry-After": "30" });
    const wait = aiPerVisitor.take(client) || aiForEveryone.take("all");
    if (wait)
      return fail(429, `The free AI allowance is used up for the next ${Math.ceil(wait / 60)} minutes. Fixed rules and recorded AI runs still work.`, { "Retry-After": String(wait) });
    // Taken before anything is awaited, so runs started together cannot all slip through.
    aiRunning += 1;
  }
  let holdsPlace = usesAi;
  const leave = () => {
    if (holdsPlace) aiRunning -= 1;
    holdsPlace = false;
  };

  let kinds = parsed.data.disruptions;
  if (custom && provider) {
    try {
      kinds = [...kinds, ...(await interpretDisruption(provider, custom, env.MODEL_TIMEOUT_MS))];
    } catch (error) {
      leave();
      if (!(error instanceof ModelError)) throw error;
      return fail(502, "The AI model could not read your description. Pick a disruption instead.");
    }
    if (kinds.length === 0) {
      leave();
      return fail(422, "That does not match anything the simulator can break. Try mentioning suppliers, stock, demand, money or systems.");
    }
  }

  const state = createInitialState();
  const incident = disrupt(state, kinds);
  const now = new Date().toISOString();
  let session: SimulationSession = {
    id: crypto.randomUUID(),
    version: 1,
    createdAt: now,
    updatedAt: now,
    state,
    incident,
    runs: [],
  };

  // Storage trouble never blocks a run. The visitor is told it was not stored.
  const store = getStore(env);
  let saved = true;
  let stored = true;
  let lastSave = Date.now();
  try {
    await store.create(session);
  } catch (error) {
    stored = saved = false;
    console.error("Could not create a session", error);
  }

  const save = async () => {
    const finished = session.runs.every((run) => run.status !== "running");
    if (!stored || (!finished && Date.now() - lastSave < SAVE_INTERVAL_MS)) return;
    lastSave = Date.now();
    try {
      const next = await store.save(session);
      session.version = next.version;
      session.updatedAt = next.updatedAt;
      saved = true;
    } catch (error) {
      saved = false;
      console.error("Could not save a session", error);
    }
  };

  const encoder = new TextEncoder();
  let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  const send = (message: StreamMessage) => {
    try {
      controller?.enqueue(encoder.encode(`${JSON.stringify(message)}\n`));
    } catch {
      controller = null; // The visitor left; the run still finishes and is saved.
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
      send({ kind: "session", session });
      const work = runRecovery({
        session,
        incident,
        strategy,
        provider,
        limits: {
          maxAgentTurns: env.MAX_AGENT_STEPS,
          maxDurationMs: env.MAX_RUN_DURATION_MS,
          maxToolRetries: env.MAX_TOOL_RETRIES,
          modelTimeoutMs: env.MODEL_TIMEOUT_MS,
          maxModelCalls: env.MAX_MODEL_CALLS_PER_RUN,
          maxTokens: env.MAX_TOKENS_PER_RUN,
        },
        allowFallback: true,
        save,
        onEvent: (event, current) => {
          session = current;
          const changed = event.type === "tool_result" && mutating.has(event.tool);
          send({ kind: "event", event, ...(changed ? { state: current.state } : {}) });
        },
      })
        .then(() => send({ kind: "done", saved }))
        .catch((error) => {
          console.error("A run failed", error);
          send({ kind: "error", message: "The run stopped because of an internal error." });
        })
        .finally(() => {
          leave();
          try {
            controller?.close();
          } catch {}
          controller = null;
        });
      after(() => work);
    },
    cancel() {
      controller = null;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
