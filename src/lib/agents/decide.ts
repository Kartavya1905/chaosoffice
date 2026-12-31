import type { Actor } from "@/types/domain";
import { ModelError } from "@/lib/providers/provider";
import { jitter } from "@/lib/providers/failover";
import { LimitReached, type RunContext } from "@/lib/orchestration/context";
import { decisionJsonSchema, decisionSchema, type Decision } from "./decision";
import { systemPrompt, userPrompt } from "./prompt";

const MAX_ATTEMPTS = 3;
const MAX_WAIT_MS = 15_000;
/** No retry can fix these. */
const PERMANENT = new Set(["auth", "config", "quota"]);

/** Asks the model for one validated decision, retrying what is worth retrying. */
export async function decide(
  run: RunContext,
  actor: Actor,
  task: string,
): Promise<Decision & { model?: string }> {
  if (!run.provider) throw new ModelError("unavailable", "No AI model is configured");
  const handoff = run.handoff && run.handoff.to === actor ? run.handoff : null;
  const prompt = userPrompt({
    state: run.state,
    actor,
    incident: run.run.incident.effects,
    memory: run.memory,
    task,
    handoff: handoff && `${handoff.from}: ${handoff.message}`,
  });
  let correction = "";
  // One decision may use up at most this much time, so a dead model cannot freeze the shop.
  const giveUpAt = run.elapsedMs() + 2 * run.limits.modelTimeoutMs;

  for (let attempt = 1; ; attempt += 1) {
    if (run.modelCalls >= run.limits.maxModelCalls)
      throw new LimitReached(`Reached the limit of ${run.limits.maxModelCalls} model calls`);
    if (run.remainingMs() <= 0) throw new LimitReached("Reached the time limit");
    run.modelCalls += 1;
    try {
      const reply = await run.provider.complete({
        system: systemPrompt(actor),
        user: prompt + correction,
        schemaName: "agent_decision",
        schema: decisionJsonSchema(actor),
        timeoutMs: Math.max(1_000, Math.min(run.limits.modelTimeoutMs, run.remainingMs())),
      });
      run.tokens += reply.tokens;
      if (reply.skipped && reply.model)
        run.emit({ type: "model_switch", actor, model: reply.model, skipped: reply.skipped });
      return { ...parseDecision(reply.text), model: reply.model };
    } catch (error) {
      if (!(error instanceof ModelError)) throw error;
      const wait = error.retryAfterMs ?? (error.kind === "invalid_output" ? 0 : jitter(1_000 * 2 ** (attempt - 1)));
      const willRetry =
        attempt < MAX_ATTEMPTS &&
        !PERMANENT.has(error.kind) &&
        run.elapsedMs() + wait < giveUpAt &&
        wait <= MAX_WAIT_MS &&
        wait < run.remainingMs();
      run.emit({ type: "model_error", actor, message: error.message, willRetry, ...(willRetry ? { attempt: attempt + 1, maxAttempts: MAX_ATTEMPTS, retryInMs: wait } : {}) });
      if (!willRetry) throw error;
      if (error.kind === "invalid_output")
        correction = "\n\nYour last reply was not valid JSON for the required schema. Reply again with only that JSON.";
      if (wait) await run.wait(wait);
    }
  }
}

export function parseDecision(text: string): Decision {
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw new ModelError("invalid_output", "The model's reply was not valid JSON");
  }
  const parsed = decisionSchema.safeParse(json);
  if (!parsed.success)
    throw new ModelError("invalid_output", "The model's reply did not match the decision format");
  return parsed.data;
}
