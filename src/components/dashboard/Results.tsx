import { Check, X } from "lucide-react";
import type { ExecutionEvent } from "@/types/domain";
import { OUTCOMES, displayMoney } from "../labels";

export const formatDuration = (ms: number) =>
  ms < 1000 ? "under 1 s" : ms < 90_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`;

export function Results({ events }: { events: ExecutionEvent[] }) {
  const finish = events.findLast((e) => e.type === "run_finished");
  const audit = events.findLast((e) => e.type === "verification");
  if (finish?.type !== "run_finished" || audit?.type !== "verification") return null;
  const { metrics: m, outcome, reason } = finish;
  const fallback = events.some((e) => e.type === "fallback");
  const facts: [string, string][] = [
    ["Orders delivered", `${m.ordersRecovered} of ${m.ordersTotal}`],
    ["Orders lost", String(m.ordersLost)],
    ["Money spent", displayMoney(m.spentCents)],
    ["Recovery time", formatDuration(m.durationMs)],
    ["Shop time", `${m.simulatedHours} h`],
    ["Tool calls", String(m.toolCalls)],
    ["Failed tool calls", String(m.failedToolCalls)],
    ["Retries that worked", String(m.successfulRetries)],
    ["Rules broken", String(m.constraintViolations)],
    ["AI calls", m.modelCalls ? `${m.modelCalls} (${m.tokens.toLocaleString("en-US")} tokens)` : "None"],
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
      <div className="mt-5 grid gap-x-10 gap-y-6 md:grid-cols-2">
        <dl className="grid grid-cols-2 content-start gap-x-6">
          {facts.map(([label, value]) => (
            <div key={label} className="border-t border-line py-2">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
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
