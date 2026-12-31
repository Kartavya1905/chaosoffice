import { toolLabel, TOOL_LABELS } from "@/lib/tools/labels";
import { AGENT_ROLES, type AgentRole, type ExecutionEvent } from "@/types/domain";

/**
 * Turns the run's event log into what the office shows. It is a pure reading
 * of recorded events: nothing here starts work, calls a model or guesses.
 */
export type AgentStatus =
  | "idle"
  | "thinking"
  | "working"
  | "approval"
  | "communicating"
  | "retry"
  | "error"
  | "done"
  | "failed";

export interface AgentVisual {
  role: AgentRole;
  status: AgentStatus;
  /** Why the agent was called, from the orchestrator. */
  task: string | null;
  decision: string | null;
  tool: string | null;
  result: string | null;
  error: string | null;
  message: { to: AgentRole; text: string } | null;
  retries: number;
  toolCalls: number;
  /** Latest event about this agent. Rises whenever something new happened. */
  seq: number;
}

export const STATUS_LABELS: Record<AgentStatus, string> = {
  idle: "Idle",
  thinking: "Deciding",
  working: "Working",
  approval: "Reviewing spending",
  communicating: "Handing over",
  retry: "Trying again",
  error: "Problem",
  done: "Finished",
  failed: "Not recovered",
};

const isRole = (actor: string): actor is AgentRole => (AGENT_ROLES as readonly string[]).includes(actor);

/** The department an event belongs to. Lone agents light up the desk whose job they are doing. */
export function departmentOf(event: ExecutionEvent): AgentRole | null {
  switch (event.type) {
    case "tool_call":
    case "tool_result":
    case "tool_error":
      return isRole(event.actor) ? event.actor : (TOOL_LABELS[event.tool]?.room ?? null);
    case "agent_activated":
    case "decision":
    case "model_error":
    case "model_switch":
    case "fallback":
      return isRole(event.actor) ? event.actor : null;
    case "handoff":
      return isRole(event.from) ? event.from : null;
    case "verification":
      return "verification";
    default:
      return null;
  }
}

export function agentVisuals(events: readonly ExecutionEvent[], running: boolean): Record<AgentRole, AgentVisual> {
  const agents = Object.fromEntries(
    AGENT_ROLES.map((role) => [
      role,
      { role, status: "idle", task: null, decision: null, tool: null, result: null, error: null, message: null, retries: 0, toolCalls: 0, seq: -1 },
    ]),
  ) as unknown as Record<AgentRole, AgentVisual>;
  let active: AgentRole | null = null;

  for (const event of events) {
    const role = departmentOf(event);
    if (!role) continue;
    const agent = agents[role];
    if (active && active !== role) {
      const before = agents[active];
      if (before.status !== "error") before.status = "done";
    }
    active = role;
    agent.seq = event.seq;
    switch (event.type) {
      case "agent_activated":
        Object.assign(agent, { status: "thinking", task: event.reason, tool: null, error: null });
        break;
      case "decision":
        Object.assign(agent, { status: "working", decision: event.summary, error: null });
        break;
      case "tool_call":
        agent.toolCalls += 1;
        agent.tool = toolLabel(event.tool);
        agent.status = event.tool === "review_spending" ? "approval" : "working";
        break;
      case "tool_result":
        Object.assign(agent, { status: event.tool === "review_spending" ? "approval" : "working", tool: toolLabel(event.tool), result: event.summary, error: null });
        break;
      case "tool_error":
        if (event.willRetry) agent.retries += 1;
        Object.assign(agent, { status: event.willRetry ? "retry" : "error", tool: toolLabel(event.tool), error: event.message });
        break;
      case "model_error":
        Object.assign(agent, { status: event.willRetry ? "retry" : "error", tool: event.willRetry ? "Asking the AI again" : null, error: event.message });
        break;
      case "model_switch":
        Object.assign(agent, { status: "thinking", tool: null, error: null });
        break;
      case "handoff":
        if (isRole(event.to) && event.to !== role) Object.assign(agent, { status: "communicating", message: { to: event.to, text: event.message } });
        break;
      case "verification": {
        const failed = event.report.checks.filter((check) => !check.passed);
        agent.result = failed.length ? null : `All ${event.report.checks.length} checks passed`;
        agent.error = failed.length ? failed.map((check) => check.detail).join("; ") : null;
        agent.status = failed.length ? "failed" : "done";
        break;
      }
    }
  }

  if (!running)
    for (const agent of Object.values(agents))
      if (!["idle", "error", "failed"].includes(agent.status)) agent.status = "done";
  return agents;
}

export const isBusy = (status: AgentStatus) =>
  status === "thinking" || status === "working" || status === "approval" || status === "communicating" || status === "retry";

export interface Handoff {
  seq: number;
  from: AgentRole;
  to: AgentRole;
  message: string;
}

/** Messages between two different agents. Notes an agent leaves itself are not shown as communication. */
export const handoffs = (events: readonly ExecutionEvent[]): Handoff[] =>
  events.flatMap((e) =>
    e.type === "handoff" && e.from !== e.to && isRole(e.from) && isRole(e.to)
      ? [{ seq: e.seq, from: e.from, to: e.to, message: e.message }]
      : [],
  );
