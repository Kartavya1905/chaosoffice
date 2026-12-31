import type { DisruptionKind, SimulationSession } from "@/types/domain";
import type { ModelProvider, ModelRequest } from "@/lib/providers/provider";
import { disrupt } from "@/lib/simulation/disruptions";
import { createInitialState } from "@/lib/simulation/seed";
import { executeTool, type ToolContext } from "@/lib/tools/execute";
import type { Actor, BusinessState, NewEvent } from "@/types/domain";

export function makeSession(kinds: DisruptionKind[] = []) {
  const state = createInitialState();
  const incident = disrupt(state, kinds);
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
  return { session, incident, state };
}

export function toolbox(state: BusinessState, maxRetries = 2) {
  const events: NewEvent[] = [];
  const context: ToolContext = {
    state,
    emit: (event) => events.push(event),
    stats: { calls: 0, failed: 0, successfulRetries: 0 },
    maxRetries,
    backoff: async () => {},
  };
  return {
    events,
    stats: context.stats,
    use: (actor: Actor, tool: string, args: unknown = {}) => executeTool(context, actor, tool, args),
  };
}

type Script = (request: ModelRequest, call: number) => unknown;

/** A stand-in model for tests only. A string is returned verbatim. */
export function scriptedModel(script: Script): ModelProvider & { calls: ModelRequest[] } {
  const calls: ModelRequest[] = [];
  return {
    model: "scripted-test-model",
    calls,
    async complete(request) {
      calls.push(request);
      const reply = script(request, calls.length);
      return {
        text: typeof reply === "string" ? reply : JSON.stringify(reply),
        tokens: 100,
      };
    },
  };
}
