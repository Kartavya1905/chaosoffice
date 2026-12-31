import type {
  Actor,
  AgentRole,
  ExecutionEvent,
  Incident,
  RunRecord,
  SimulationSession,
  Strategy,
} from "@/types/domain";
import { decide } from "@/lib/agents/decide";
import { ModelError, type ModelProvider } from "@/lib/providers/provider";
import { checkConstraints, verify } from "@/lib/verification/checks";
import { LimitReached, RunContext, type RunLimits } from "./context";
import { runPlaybook } from "./playbook";
import { chooseNext, pendingWork } from "./routing";

const MAX_CORRECTIONS = 2;
/** Turns in a row that change nothing before an agent is passed over. */
const MAX_IDLE_TURNS = 2;
/** The same allowance as the team gets across its four working roles. */
const MAX_SOLO_IDLE_TURNS = 4 * MAX_IDLE_TURNS;

/** One agent turn: decide, use tools, hand off. Returns whether anything changed. */
async function takeTurn(run: RunContext, actor: Actor, reason: string) {
  run.assertWithinLimits();
  run.agentTurns += 1;
  run.emit({ type: "agent_activated", actor, reason });

  const decision = await decide(run, actor, reason);
  run.emit({
    type: "decision",
    actor,
    source: "model",
    ...(decision.model ? { model: decision.model } : {}),
    summary: decision.summary,
    evidence: decision.evidence,
  });
  run.handoff = null;

  const before = JSON.stringify(run.state);
  for (const call of decision.toolCalls) {
    if (run.remainingMs() <= 0) throw new LimitReached("Reached the time limit");
    await run.useTool(actor, call.tool, call.args ?? {});
  }

  const { to, message } = decision.handoff;
  if (to !== "none" && to !== actor && actor !== "solo") {
    run.handoff = { from: actor, to, message };
    run.emit({ type: "handoff", from: actor, to, message });
  }
  const changed = JSON.stringify(run.state) !== before;
  if (!changed && actor !== "verification")
    run.remember(`${actor}: that turn changed nothing. Reading and handing off do not move the work forward.`);
  return { changed, decision };
}

async function runTeam(run: RunContext, save: () => Promise<void>) {
  const idle = new Map<AgentRole, number>();
  const stalled = () => new Set([...idle].filter(([, turns]) => turns >= MAX_IDLE_TURNS).map(([role]) => role));
  let corrections = 0;

  for (;;) {
    const task = chooseNext(run.state, run.handoff?.to ?? null, stalled());
    if (task) {
      const { changed } = await takeTurn(run, task.role, task.reason);
      if (changed) idle.clear();
      else idle.set(task.role, (idle.get(task.role) ?? 0) + 1);
      await save();
      continue;
    }

    // Nobody has work left, or nobody can make progress: audit the result.
    await takeTurn(run, "verification", "Check whether the business really recovered");
    const report = verify(run.state);
    run.emit({ type: "verification", report, final: false });
    await save();

    const corrective = run.handoff as { to: AgentRole } | null;
    if (report.outcome === "recovered" || !corrective || corrections >= MAX_CORRECTIONS) return;
    corrections += 1;
    idle.clear();
    if (!chooseNext(run.state, corrective.to, stalled())) return;
  }
}

/**
 * The single agent sees the same work list that routes the team, so the two
 * differ in how the work is divided, not in what they are told.
 */
async function runSolo(run: RunContext, save: () => Promise<void>) {
  let idle = 0;
  while (idle < MAX_SOLO_IDLE_TURNS) {
    const work = pendingWork(run.state).map((task) => task.reason);
    if (!work.length) return;
    const { changed } = await takeTurn(run, "solo", work.join("; "));
    await save();
    if (verify(run.state).outcome === "recovered") return;
    idle = changed ? 0 : idle + 1;
  }
}

export interface RunOptions {
  session: SimulationSession;
  incident: Incident;
  strategy: Strategy;
  provider: ModelProvider | null;
  limits: RunLimits;
  /** Let the labelled playbook finish if the model stops answering. */
  allowFallback: boolean;
  onEvent?: (event: ExecutionEvent, session: SimulationSession) => void;
  save?: () => Promise<void>;
  wait?: (ms: number) => Promise<void>;
}

/**
 * Runs one recovery from start to verdict. The verdict always comes from
 * deterministic verification, whatever the agents claimed.
 */
export async function runRecovery(options: RunOptions): Promise<RunRecord> {
  const { session, incident, strategy, provider } = options;
  const usesModel = strategy !== "rules";
  const record: RunRecord = {
    id: crypto.randomUUID(),
    strategy,
    model: usesModel ? (provider?.model ?? null) : null,
    incident,
    startedAt: new Date().toISOString(),
    status: "running",
    outcome: null,
    metrics: null,
    events: [],
    usedFallback: false,
  };
  session.runs.push(record);

  const save = options.save ?? (async () => {});
  const run = new RunContext(
    session,
    record,
    provider,
    options.limits,
    (event) => options.onEvent?.(event, session),
    options.wait,
  );
  run.emit({ type: "run_started", strategy, model: record.model, title: incident.title });
  await save();

  let reason: string | null = null;
  try {
    if (strategy === "rules") await runPlaybook(run);
    else if (strategy === "solo") await runSolo(run, save);
    else await runTeam(run, save);
  } catch (error) {
    if (error instanceof LimitReached) {
      reason = error.message;
    } else if (error instanceof ModelError) {
      reason = `The AI model stopped answering: ${error.message}`;
      if (options.allowFallback) {
        record.usedFallback = true;
        run.emit({
          type: "fallback",
          actor: "rules",
          message: `${error.message}. Fixed rules take over; the steps below are not AI decisions.`,
        });
        await runPlaybook(run);
        reason = "Finished by fixed rules after the AI model stopped answering";
      }
    } else {
      throw error;
    }
  }

  const report = verify(run.state);
  const violations = checkConstraints(run.state).filter((c) => !c.passed).length;
  run.emit({ type: "verification", report, final: true });
  record.outcome = report.outcome;
  record.metrics = run.metrics(report.ordersTotal, violations);
  record.status = "finished";
  incident.status = report.outcome;
  run.emit({
    type: "run_finished",
    outcome: report.outcome,
    reason:
      reason ??
      (report.outcome === "recovered"
        ? "All recovery work is finished"
        : pendingWork(run.state).length
          ? "The agents stopped making progress with work still open"
          : "No further recovery work was possible"),
    metrics: record.metrics,
  });
  await save();
  return record;
}
