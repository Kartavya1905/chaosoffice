import type {
  Actor,
  AgentRole,
  ExecutionEvent,
  NewEvent,
  RunMetrics,
  RunRecord,
  SimulationSession,
} from "@/types/domain";
import type { ModelProvider } from "@/lib/providers/provider";
import type { ToolContext, ToolOutcome, ToolStats } from "@/lib/tools/execute";
import { executeTool } from "@/lib/tools/execute";

export interface RunLimits {
  maxAgentTurns: number;
  maxDurationMs: number;
  maxToolRetries: number;
  modelTimeoutMs: number;
  maxModelCalls: number;
  maxTokens: number;
}

export const DEFAULT_LIMITS: RunLimits = {
  maxAgentTurns: 24,
  maxDurationMs: 120_000,
  maxToolRetries: 2,
  modelTimeoutMs: 20_000,
  maxModelCalls: 30,
  maxTokens: 90_000,
};

export interface Handoff {
  from: Actor;
  to: AgentRole;
  message: string;
}

/** A run stopped by one of its own limits. */
export class LimitReached extends Error {}

/** Everything one run needs, passed explicitly instead of held globally. */
export class RunContext {
  readonly toolStats: ToolStats = { calls: 0, failed: 0, successfulRetries: 0 };
  /** Shared memory: short factual notes every agent can read. */
  readonly memory: string[] = [];
  handoff: Handoff | null = null;
  agentTurns = 0;
  modelCalls = 0;
  tokens = 0;
  private readonly startedAt = performance.now();

  constructor(
    readonly session: SimulationSession,
    readonly run: RunRecord,
    readonly provider: ModelProvider | null,
    readonly limits: RunLimits,
    private readonly listener: (event: ExecutionEvent) => void = () => {},
    readonly wait: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {}

  get state() {
    return this.session.state;
  }

  elapsedMs() {
    return Math.round(performance.now() - this.startedAt);
  }

  remainingMs() {
    return this.limits.maxDurationMs - this.elapsedMs();
  }

  emit = (event: NewEvent) => {
    const full = { ...event, seq: this.run.events.length + 1, at: this.elapsedMs() };
    this.run.events.push(full);
    this.listener(full);
  };

  remember(note: string) {
    this.memory.push(note);
  }

  /** Throws when any budget is used up; called before each agent turn. */
  assertWithinLimits() {
    if (this.agentTurns >= this.limits.maxAgentTurns)
      throw new LimitReached(`Reached the limit of ${this.limits.maxAgentTurns} agent turns`);
    if (this.remainingMs() <= 0)
      throw new LimitReached(`Reached the time limit of ${Math.round(this.limits.maxDurationMs / 1000)} s`);
    if (this.modelCalls >= this.limits.maxModelCalls)
      throw new LimitReached(`Reached the limit of ${this.limits.maxModelCalls} model calls`);
    if (this.tokens >= this.limits.maxTokens)
      throw new LimitReached(`Reached the limit of ${this.limits.maxTokens} tokens`);
  }

  async useTool(actor: Actor, name: string, args: unknown): Promise<ToolOutcome> {
    const context: ToolContext = {
      state: this.state,
      emit: this.emit,
      stats: this.toolStats,
      maxRetries: this.limits.maxToolRetries,
      backoff: (attempt) => this.wait(300 * 2 ** (attempt - 1)),
    };
    const outcome = await executeTool(context, actor, name, args);
    this.remember(
      outcome.ok
        ? `${actor} ${name}: ${outcome.summary}`
        : `${actor} ${name} FAILED (${outcome.code}): ${outcome.message}`,
    );
    return outcome;
  }

  metrics(ordersTotal: number, violations: number): RunMetrics {
    const { state } = this;
    return {
      durationMs: this.elapsedMs(),
      ordersRecovered: state.orders.filter((o) => o.status === "fulfilled").length,
      ordersTotal,
      ordersLost: state.orders.filter((o) => o.status === "lost").length,
      spentCents: state.budget.spentCents,
      toolCalls: this.toolStats.calls,
      failedToolCalls: this.toolStats.failed,
      successfulRetries: this.toolStats.successfulRetries,
      constraintViolations: violations,
      modelCalls: this.modelCalls,
      tokens: this.tokens,
      agentTurns: this.agentTurns,
      simulatedHours: state.clockHour,
    };
  }
}
