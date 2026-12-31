import { DISRUPTION_CATALOG } from "@/lib/simulation/disruptions";
import { recordingName, type BenchmarkReport, type BenchmarkResult } from "@/lib/benchmarks/types";
import { DISRUPTIONS, type Strategy } from "@/types/domain";
import { formatDuration } from "../dashboard/Results";
import { OUTCOMES, STRATEGY_NAMES, displayMoney } from "../labels";

const STRATEGIES: Strategy[] = ["rules", "solo", "team"];
const sum = (runs: BenchmarkResult[], pick: (r: BenchmarkResult) => number) => runs.reduce((n, r) => n + pick(r), 0);

interface Props {
  report: BenchmarkReport | null;
  onWatch: (name: string) => void;
  disabled: boolean;
}

export function Benchmarks({ report, onWatch, disabled }: Props) {
  if (!report || report.results.length === 0) return null;
  const by = (strategy: Strategy) => report.results.filter((r) => r.strategy === strategy);
  const totals: [string, (runs: BenchmarkResult[]) => string][] = [
    ["Fully recovered", (r) => `${r.filter((x) => x.outcome === "recovered").length} of ${r.length} runs`],
    ["Orders delivered", (r) => `${sum(r, (x) => x.metrics.ordersRecovered)} of ${sum(r, (x) => x.metrics.ordersTotal)}`],
    ["Average spend", (r) => displayMoney(Math.round(sum(r, (x) => x.metrics.spentCents) / r.length))],
    ["Refused or failed tool calls", (r) => String(sum(r, (x) => x.metrics.failedToolCalls))],
    ["Bookkeeping rules broken", (r) => String(sum(r, (x) => x.metrics.constraintViolations))],
    ["Average time", (r) => formatDuration(sum(r, (x) => x.metrics.durationMs) / r.length)],
    ["Average tokens", (r) => Math.round(sum(r, (x) => x.metrics.tokens) / r.length).toLocaleString("en-US")],
  ];
  const measured = STRATEGIES.filter((s) => by(s).length > 0);

  return (
    <section aria-labelledby="benchmark">
      <h2 id="benchmark" className="text-2xl font-semibold">How the three approaches compare</h2>
      <p className="mt-1 max-w-3xl text-muted">
        <strong className="font-semibold text-ink">Exploratory benchmark: one run per approach per disruption.</strong>{" "}
        That is too few to name a winner, and the agents&apos; instructions were improved by studying these same six
        disruptions. It shows the trade-offs between approaches, not a proven winner. Each approach started from the same shop and the same disruption. These are recorded results, including the
        failures. Model: {report.model}. {report.environment}. Benchmark version {report.fingerprint}, {report.results.length} runs.
        They were measured before agents were given delivery deadlines per supplier (31 December 2026), so new live runs
        can turn out differently.
        {report.repeated
          ? ` ${report.repeated} AI ${report.repeated === 1 ? "run was" : "runs were"} repeated because the AI service stopped answering part-way.`
          : ""}
      </p>
      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left">
          <thead>
            <tr>
              <th scope="col" className="py-2 pr-4 font-normal text-muted">Disruption</th>
              {measured.map((s) => (
                <th key={s} scope="col" className="py-2 pr-4 font-semibold">{STRATEGY_NAMES[s]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DISRUPTIONS.map((scenario) => (
              <tr key={scenario} className="border-t border-line align-top">
                <th scope="row" className="py-2.5 pr-4 font-medium">{DISRUPTION_CATALOG[scenario].label}</th>
                {measured.map((s) => {
                  const runs = by(s).filter((r) => r.scenario === scenario);
                  return (
                    <td key={s} className="py-2.5 pr-4">
                      {runs.length === 0 && <span className="text-muted">Not measured</span>}
                      {runs.map((r) => (
                        <span key={r.trial} className="block" title={r.reason}>
                          <span className={`font-medium ${OUTCOMES[r.outcome].tone}`}>{OUTCOMES[r.outcome].short}</span>
                          <span className="block text-sm tabular-nums text-muted">
                            {r.metrics.ordersRecovered} of {r.metrics.ordersTotal} orders, {displayMoney(r.metrics.spentCents)}
                          </span>
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => onWatch(recordingName(r))}
                            aria-label={`Watch the recording: ${DISRUPTION_CATALOG[scenario].label}, ${STRATEGY_NAMES[s]}`}
                            className="text-sm underline underline-offset-2 disabled:opacity-40"
                          >
                            Watch
                          </button>
                        </span>
                      ))}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            {totals.map(([label, format], i) => (
              <tr key={label} className={i === 0 ? "border-t-2 border-ink" : "border-t border-line"}>
                <th scope="row" className="py-2 pr-4 font-normal text-muted">{label}</th>
                {measured.map((s) => (
                  <td key={s} className="py-2 pr-4 tabular-nums">{format(by(s))}</td>
                ))}
              </tr>
            ))}
          </tfoot>
        </table>
      </div>
    </section>
  );
}
