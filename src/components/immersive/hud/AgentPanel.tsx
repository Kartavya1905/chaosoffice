import { DEPARTMENTS } from "@/lib/immersive/office-config";
import { departmentOf, STATUS_LABELS, type AgentVisual } from "@/lib/immersive/state-adapter";
import { toolLabel } from "@/lib/tools/labels";
import type { AgentRole, BusinessState, ExecutionEvent } from "@/types/domain";
import { ACTOR_NAMES } from "../../labels";
import { drawDepartment, type Pen } from "../screens";
import { ScreenPicture } from "./ScreenPicture";

const JOBS: Record<AgentRole, string> = {
  inventory: "Finds shortages, holds stock for orders and books in deliveries.",
  procurement: "Compares suppliers and proposes purchases.",
  finance: "Checks the budget and approves or rejects spending.",
  operations: "Delivers orders and decides when shop time moves on.",
  verification: "Calls for the final checks. The checks themselves are code, not AI.",
};

function Facts({ title, items, empty }: { title: string; items: React.ReactNode[]; empty: string }) {
  return (
    <section className="mt-6">
      <h3 className="font-semibold">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-1 text-sm text-muted">{empty}</p>
      ) : (
        <ul className="mt-1">{items.map((item, i) => <li key={i} className="border-t border-line py-2 text-sm [overflow-wrap:anywhere]">{item}</li>)}</ul>
      )}
    </section>
  );
}

/** Everything recorded about one agent. The words are the run's own; nothing is added. */
export function AgentPanel({ agent, events, shop }: { agent: AgentVisual; events: ExecutionEvent[]; shop: BusinessState }) {
  const { role } = agent;
  const mine = events.filter((event) => departmentOf(event) === role);
  const received = events.flatMap((e) => (e.type === "handoff" && e.to === role && e.from !== role ? [e] : []));
  const sent = mine.flatMap((e) => (e.type === "handoff" ? [e] : []));
  const decisions = mine.flatMap((e) => (e.type === "decision" ? [e] : []));
  const actions = mine.flatMap((e) => (e.type === "tool_result" || e.type === "tool_error" ? [e] : []));
  const verification = mine.findLast((e) => e.type === "verification");
  const tones: Partial<Record<AgentVisual["status"], string>> = { error: "text-bad", failed: "text-bad", retry: "text-warn", done: "text-good" };
  return (
    <div>
      <p className="flex items-start gap-3 text-muted">
        <span aria-hidden="true" className="mt-1.5 size-3 shrink-0 rounded-sm" style={{ background: DEPARTMENTS[role].accent }} />
        {JOBS[role]}
      </p>
      <dl className="mt-5 grid grid-cols-3 gap-x-4">
        {[
          ["Status", STATUS_LABELS[agent.status], tones[agent.status]],
          ["Tool calls", String(agent.toolCalls)],
          ["Retries", String(agent.retries)],
        ].map(([label, value, tone]) => (
          <div key={label} className="border-t border-line py-2">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className={`font-semibold ${tone ?? ""}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <ScreenPicture label={`${ACTOR_NAMES[role]} records on screen now`} draw={(pen: Pen) => drawDepartment(pen, role, shop, events)} />
      {agent.task && <Facts title="Called because" items={[agent.task]} empty="" />}
      {verification?.type === "verification" && (
        <Facts
          title="Latest checks"
          empty=""
          items={verification.report.checks.map((check) => (
            <>
              <span className={`font-medium ${check.passed ? "text-good" : "text-bad"}`}>{check.passed ? "Passed" : "Failed"}: </span>
              {check.label}. <span className="text-muted">{check.detail}</span>
            </>
          ))}
        />
      )}
      {role !== "verification" && (
        <Facts
          title="Decisions"
          empty="No decision yet."
          items={decisions.toReversed().map((d) => (
            <>
              <p>{d.summary}</p>
              {d.evidence.length > 0 && <p className="mt-1 text-muted">Based on: {d.evidence.join("; ")}</p>}
              <p className="mt-1 text-xs text-muted">{d.source === "model" ? `Decided by ${d.model ?? "the AI model"}` : "Fixed rule, no AI"}</p>
            </>
          ))}
        />
      )}
      <Facts
        title="Tools used"
        empty="No tool used yet."
        items={actions.toReversed().map((a) => (
          <>
            <p className="font-medium">{toolLabel(a.tool)}</p>
            {a.type === "tool_result" ? (
              <p className="text-muted">{a.summary}{a.attempt > 1 ? ` Worked on try ${a.attempt}.` : ""}</p>
            ) : (
              <p className="text-bad">{a.message}{a.willRetry ? " Trying again." : ""}</p>
            )}
          </>
        ))}
      />
      <Facts title="Messages received" empty="None." items={received.toReversed().map((h) => <><span className="font-medium">From {ACTOR_NAMES[h.from]}: </span>{h.message}</>)} />
      <Facts title="Messages sent" empty="None." items={sent.toReversed().map((h) => <><span className="font-medium">To {ACTOR_NAMES[h.to]}: </span>{h.message}</>)} />
    </div>
  );
}
