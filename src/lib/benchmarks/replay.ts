import { disrupt } from "@/lib/simulation/disruptions";
import { createInitialState } from "@/lib/simulation/seed";
import { executeTool } from "@/lib/tools/execute";
import { verify } from "@/lib/verification/checks";
import type { RunRecord, SimulationSession } from "@/types/domain";
import type { StreamMessage } from "@/types/stream";

/**
 * Re-runs a recorded run's tool calls on a fresh shop, without a model. If the
 * recording is honest, the shop ends in the same place with the same verdict.
 * Also returns the messages a visitor would have received live.
 */
export async function replayRun(
  run: RunRecord,
): Promise<{ session: SimulationSession; messages: StreamMessage[]; problems: string[] }> {
  const state = createInitialState();
  const incident = disrupt(state, run.incident.kinds);
  const session: SimulationSession = {
    id: run.id,
    version: 1,
    createdAt: run.startedAt,
    updatedAt: run.startedAt,
    state,
    incident,
    runs: [run],
  };
  const messages: StreamMessage[] = [{ kind: "session", session: structuredClone(session) }];
  const context = {
    state,
    emit: () => {},
    stats: { calls: 0, failed: 0, successfulRetries: 0 },
    maxRetries: 2,
    backoff: async () => {},
  };
  const problems: string[] = [];
  const succeeded = new Set(run.events.flatMap((e) => (e.type === "tool_result" ? [e.callId] : [])));

  for (const event of run.events) {
    messages.push(
      event.type === "tool_result"
        ? { kind: "event", event, state: structuredClone(state) }
        : { kind: "event", event },
    );
    if (event.type !== "tool_call") continue;
    const outcome = await executeTool(context, event.actor, event.tool, event.args);
    if (outcome.ok !== succeeded.has(event.callId))
      problems.push(`${event.callId} ${event.tool} ${outcome.ok ? "succeeded" : "failed"} on replay`);
  }

  const { outcome } = verify(state);
  if (outcome !== run.outcome) problems.push(`verdict was ${run.outcome}, replay gives ${outcome}`);
  const delivered = state.orders.filter((o) => o.status === "fulfilled").length;
  if (delivered !== run.metrics?.ordersRecovered)
    problems.push(`${run.metrics?.ordersRecovered} orders recorded, replay gives ${delivered}`);

  messages.push({ kind: "done", saved: true });
  return { session, messages, problems };
}
