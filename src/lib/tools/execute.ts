import type { Actor, BusinessState, NewEvent } from "@/types/domain";
import { checkConstraints } from "@/lib/verification/checks";
import { TOOLS, ToolError, toolsFor, type ToolOutput } from "./registry";

export interface ToolStats {
  calls: number;
  failed: number;
  successfulRetries: number;
}

export interface ToolContext {
  state: BusinessState;
  emit: (event: NewEvent) => void;
  stats: ToolStats;
  maxRetries: number;
  /** Real-time pause before a retry. Injected so tests need not wait. */
  backoff: (attempt: number) => Promise<void>;
}

export type ToolOutcome =
  | ({ ok: true } & ToolOutput)
  | { ok: false; code: string; message: string };

/** Simulated supplier outages hit the network step, before anything is charged. */
function applyFault(state: BusinessState, tool: string, args: unknown) {
  if (tool !== "execute_purchase") return;
  const { purchaseOrderId } = args as { purchaseOrderId: string };
  const po = state.purchaseOrders.find((p) => p.id === purchaseOrderId);
  if (po?.status !== "approved") return;
  const fault = state.faults.find((f) => f.supplierId === po.supplierId);
  if (!fault || fault.remainingFailures === 0) return;
  if (fault.remainingFailures !== null) fault.remainingFailures -= 1;
  const supplier = state.suppliers.find((s) => s.id === po.supplierId)!;
  throw new ToolError("TIMEOUT", `${supplier.name} ordering service timed out`, true);
}

/**
 * The only way anything changes the business. Checks permission and arguments,
 * applies the tool to a copy, and keeps the copy only if every rule still holds.
 */
export async function executeTool(
  context: ToolContext,
  actor: Actor,
  name: string,
  rawArgs: unknown,
): Promise<ToolOutcome> {
  const { state, emit, stats } = context;
  stats.calls += 1;
  const callId = `call-${stats.calls}`;
  emit({ type: "tool_call", callId, actor, tool: name, args: rawArgs });

  for (let attempt = 1; ; attempt += 1) {
    const started = performance.now();
    try {
      const tool = TOOLS.find((t) => t.name === name);
      if (!tool) throw new ToolError("UNKNOWN_TOOL", `There is no tool called ${String(name).slice(0, 40)}`);
      if (!toolsFor(actor).includes(tool))
        throw new ToolError("FORBIDDEN", `${actor} may not use ${name}`);
      const parsed = tool.input.safeParse(rawArgs);
      if (!parsed.success)
        throw new ToolError(
          "INVALID_ARGUMENTS",
          parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ").slice(0, 300),
        );

      applyFault(state, name, parsed.data);
      const draft = structuredClone(state);
      const output = tool.run(draft, parsed.data as never);

      if (tool.mutates) {
        const broken = checkConstraints(draft).filter((c) => !c.passed);
        const already = new Set(
          checkConstraints(state).filter((c) => !c.passed).map((c) => c.id),
        );
        const caused = broken.filter((c) => !already.has(c.id));
        if (caused.length)
          throw new ToolError("CONSTRAINT", caused.map((c) => c.detail).join("; "));
        Object.assign(state, draft);
      }

      if (attempt > 1) stats.successfulRetries += 1;
      emit({
        type: "tool_result",
        callId,
        actor,
        tool: name,
        summary: output.summary,
        attempt,
        replayed: output.replayed ?? false,
        durationMs: Math.round(performance.now() - started),
      });
      return { ok: true, ...output };
    } catch (error) {
      const known = error instanceof ToolError;
      const code = known ? error.code : "INTERNAL";
      const message = known ? error.message : "The tool failed unexpectedly";
      const willRetry = known && error.retryable && attempt <= context.maxRetries;
      if (!known) console.error(`Tool ${name} failed`, error);
      emit({ type: "tool_error", callId, actor, tool: name, code, message, attempt, willRetry });
      if (!willRetry) {
        stats.failed += 1;
        return { ok: false, code, message };
      }
      await context.backoff(attempt);
    }
  }
}
