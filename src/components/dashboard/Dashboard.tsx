"use client";

import { recordingName, type BenchmarkReport } from "@/lib/benchmarks/types";
import { operationalHealth } from "@/lib/simulation/queries";
import type { RunRequest } from "@/lib/validation/run-request";
import { Benchmarks } from "../benchmarks/Benchmarks";
import { ChaosPanel } from "../chaos/ChaosPanel";
import { OUTCOMES } from "../labels";
import { RunBadge } from "../RunBadge";
import { Office } from "../office/Office";
import { Feed } from "./Feed";
import { Overview } from "./Overview";
import { Records } from "./Records";
import { Results } from "./Results";
import type { Simulation } from "./use-simulation";

interface Props {
  sim: Simulation;
  model: string | null;
  benchmark: BenchmarkReport | null;
  /** The switch between this page and the 3D office. */
  views?: React.ReactNode;
}

export function Dashboard({ sim, model, benchmark, views }: Props) {
  // On a phone the office sits below the form, so bring it into view.
  const showOffice = () => {
    if (window.innerWidth < 1024) document.getElementById("office")?.scrollIntoView();
  };
  const start = (request: RunRequest) => {
    void sim.start(request);
    showOffice();
  };
  const watch = (name: string) => {
    void sim.watch(name);
    if (window.innerWidth < 1024) showOffice();
    else window.scrollTo({ top: 0 });
  };
  const teamRuns = benchmark?.results.filter((r) => r.strategy === "team") ?? [];
  const showcase = teamRuns.find((r) => r.outcome === "recovered") ?? teamRuns[0];
  const running = sim.phase === "running" || sim.phase === "starting";
  const started = sim.events.find((e) => e.type === "run_started");
  const strategy = started?.type === "run_started" ? started.strategy : null;
  const finish = sim.events.findLast((e) => e.type === "run_finished");
  const outcome = finish?.type === "run_finished" ? finish.outcome : null;
  const incident = sim.incident && { ...sim.incident, status: outcome ?? sim.incident.status };

  const sign = outcome
    ? { text: OUTCOMES[outcome].title, tone: OUTCOMES[outcome].tone }
    : incident
      ? { text: incident.title, tone: "text-bad" }
      : operationalHealth(sim.business).level === "healthy"
        ? { text: "Open for business", tone: "text-good" }
        : { text: "Disrupted", tone: "text-bad" };

  return (
    <div className="mx-auto flex max-w-[96rem] flex-col gap-6 px-4 py-5 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">ChaosOffice</h1>
          <p className="text-muted">Break the business. Watch AI rebuild it.</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {views}
          <span className="text-muted">{model ? `AI model: ${model}` : "No AI model connected"}</span>
          <button
            type="button"
            onClick={sim.reset}
            disabled={sim.phase === "idle" || sim.phase === "starting"}
            className="rounded-md border border-ink px-3 py-1.5 font-medium enabled:hover:bg-white disabled:opacity-40"
          >
            Reset shop
          </button>
        </div>
      </header>

      <Overview business={sim.business} incident={incident} />

      {(sim.error || !sim.saved) && (
        <p role="alert" className="border-l-4 border-bad bg-white px-4 py-3">
          {sim.error ?? "This run finished but could not be saved, so its link will not reopen it."}{" "}
          {sim.phase === "idle" && showcase && (
            <button type="button" onClick={() => watch(recordingName(showcase))} className="font-medium underline underline-offset-2">
              Watch a recorded AI run
            </button>
          )}
        </p>
      )}

      <RunBadge sim={sim} />
      {sim.recording && (
        <p className="text-sm text-muted">
          Recorded benchmark run{sim.recording.model ? ` with ${sim.recording.model}` : ""}. The decisions and times in
          the log are the original ones; only the waiting is shortened. The tool calls run again on a new shop.
        </p>
      )}
      {!model && !sim.recording && showcase && sim.phase === "idle" && !sim.error && (
        <p className="border-l-4 border-ink bg-white px-4 py-3">
          Live AI is off because no model is connected.{" "}
          <button type="button" onClick={() => watch(recordingName(showcase))} className="font-medium underline underline-offset-2">
            Watch a recorded AI team run
          </button>
        </p>
      )}

      <main className="flex flex-col gap-14">
        <div className="grid items-start gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[18rem_minmax(0,1fr)_21rem]">
          <ChaosPanel model={model} busy={running} onStart={start} />
          <div>
            <Office business={sim.business} events={sim.events} phase={sim.phase} strategy={strategy} sign={sign} />
            {incident && (
              <div className="mt-5">
                <h2 className="font-semibold">What broke</h2>
                <ul className="mt-1 list-disc pl-5 text-sm text-muted">
                  {incident.effects.map((effect) => (
                    <li key={effect}>{effect}</li>
                  ))}
                </ul>
              </div>
            )}
            <Results events={sim.events} />
          </div>
          <div className="lg:col-span-2 xl:col-span-1">
            <Feed events={sim.events} running={running} onSkip={sim.skip} />
          </div>
        </div>
        <Records business={sim.business} />
        <Benchmarks report={benchmark} onWatch={watch} disabled={running} />
      </main>

      <footer className="border-t border-line py-4 text-sm text-muted">
        Everything here is simulated. No real purchases, payments or messages are made.
      </footer>
    </div>
  );
}
