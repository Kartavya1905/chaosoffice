import { Check, X } from "lucide-react";
import type { ExecutionEvent } from "@/types/domain";
import { OUTCOMES, displayMoney } from "../labels";

export const formatDuration = (ms: number) =>
  ms < 1000 ? "under 1 s" : ms < 90_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`;

/** Says plainly which decisions came from AI, from a backup model, or from fixed rules. */
export function whoDecided(events: ExecutionEvent[]): string[] {
  const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const decisions = events.filter((e) => e.type === "decision");
  const ai = decisions.filter((e) => e.source === "model");
  const rules = decisions.length - ai.length;
  const models = new Map<string, number>();
  for (const e of ai) if (e.model) models.set(e.model, (models.get(e.model) ?? 0) + 1);
  const retries = events.filter((e) => e.type === "model_error" && e.willRetry).length;
  const switches = events.filter((e) => e.type === "model_switch").length;
  return [
    ...(ai.length ? [`${count(ai.length, "AI decision")}${models.size ? `: ${[...models].map(([m, n]) => `${n} by ${m}`).join(", ")}` : ""}`] : []),
    ...(rules ? [`${count(rules, "fixed-rule step")}, not AI`] : []),
    ...(retries ? [`${count(retries, "AI retry", "AI retries")}`] : []),
    ...(switches ? [`${count(switches, "time")} a backup AI model had to answer`] : []),
  ];
}

export function Results({ events }: { events: ExecutionEvent[] }) {
  const finish = events.findLast((e) => e.type === "run_finished");
  const audit = events.findLast((e) => e.type === "verification");
  if (finish?.type !== "run_finished" || audit?.type !== "verification") return null;
  const { metrics: m, outcome, reason } = finish;
  const fallback = events.some((e) => e.type === "fallback");
  const deciders = whoDecided(events);
  const facts: [string, string][] = [
    ["Shop time", `${m.simulatedHours} h`],
    ["Tool calls", String(m.toolCalls)],
    ["Refused or failed tool calls", String(m.failedToolCalls)],
    ["Retries that worked", String(m.successfulRetries)],
    ["Bookkeeping rules broken", String(m.constraintViolations)],
    ["AI calls", m.modelCalls ? `${m.modelCalls} (${m.tokens.toLocaleString("en-US")} tokens)` : "None"],
  ];
  const passed = audit.report.checks.filter((c) => c.passed).length;
  const main: [string, string, string?][] = [
    ["Orders delivered", `${m.ordersRecovered} of ${m.ordersTotal}`, m.ordersRecovered === m.ordersTotal ? "text-good" : "text-warn"],
    ["Orders lost", String(m.ordersLost), m.ordersLost ? "text-bad" : undefined],
    ["Checks passed", `${passed} of ${audit.report.checks.length}`, passed === audit.report.checks.length ? "text-good" : "text-bad"],
    ["Money spent", displayMoney(m.spentCents)],
    [outcome === "recovered" ? "Recovery time" : "Execution time", formatDuration(m.durationMs)],
  ];
  return (
    <section aria-labelledby="result" className="mt-8">
      <h2 id="result" className={`text-2xl font-semibold ${OUTCOMES[outcome].tone}`}>{OUTCOMES[outcome].title}</h2>
      <p className="mt-1 text-muted">{reason}.</p>
      {fallback && (
        <p className="mt-3 border-l-4 border-warn pl-3">
          The AI model stopped answering during this run, so fixed rules finished the job. This is not a pure AI result.
        </p>
      )}
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-y-2 border-ink py-4 sm:grid-cols-3 lg:grid-cols-5">
        {main.map(([label, value, tone]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className={`text-2xl font-semibold tabular-nums ${tone ?? ""}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 grid gap-x-10 gap-y-6 md:grid-cols-2">
        <dl className="grid grid-cols-2 content-start gap-x-6">
          {facts.map(([label, value]) => (
            <div key={label} className="border-t border-line py-2">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
          <div className="col-span-2 border-t border-line py-2">
            <dt className="text-sm text-muted">Who decided</dt>
            <dd className="text-sm">
              <ul>{deciders.map((line) => <li key={line}>{line}</li>)}</ul>
            </dd>
          </div>
        </dl>
        <div>
          <h3 className="mb-1 font-semibold">Independent checks</h3>
          <ul>
            {audit.report.checks.map((check) => (
              <li key={check.id} className="flex gap-2.5 border-t border-line py-2 text-sm">
                {check.passed ? (
                  <Check aria-label="Passed" className="mt-0.5 size-4 shrink-0 text-good" />
                ) : (
                  <X aria-label="Failed" className="mt-0.5 size-4 shrink-0 text-bad" />
                )}
                <span>
                  {check.label}
                  <span className="block text-muted">{check.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
