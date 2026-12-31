import { Pause, Play, RotateCcw } from "lucide-react";
import type { ExecutionEvent, RunRecord } from "@/types/domain";
import type { Phase, Simulation } from "./dashboard/use-simulation";

export interface RunLabel {
  source: "live" | "recording" | "saved";
  /** Always true of the run on screen, never a guess. */
  title: string;
  text: string;
  tone: "ai" | "past" | "rules" | "fallback";
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** Says where the run on screen comes from and who decides in it. Null before any run. */
export function runLabel(view: { phase: Phase; events: ExecutionEvent[]; recording: RunRecord | null; reopened: boolean }): RunLabel | null {
  const started = view.events.find((e) => e.type === "run_started");
  const strategy = view.recording?.strategy ?? (started?.type === "run_started" ? started.strategy : null);
  if (!strategy) return null;
  const source = view.recording ? "recording" : view.reopened ? "saved" : "live";
  const finished = view.phase === "finished";
  const past = view.recording ? `Recorded on ${day(view.recording.startedAt)}, run ${view.recording.id.slice(0, 8)}.` : "This run finished earlier.";

  if (strategy === "rules")
    return { source, tone: "rules", title: "FIXED-RULE SIMULATION", text: source === "live" ? "A script decides. No AI is used." : `${past} A script decided. No AI was used.` };
  if (view.events.some((e) => e.type === "fallback"))
    return {
      source,
      tone: "fallback",
      title: finished || source !== "live" ? "FALLBACK USED" : "FALLBACK ACTIVE",
      text: `${source === "live" ? "" : `${past} `}The AI stopped answering, so fixed rules took over. The later steps are not AI decisions.`,
    };
  if (source === "recording") return { source, tone: "past", title: "RECORDED AI EXECUTION", text: `Replay of a previous real AI run. No new model calls are being made. ${past}` };
  if (source === "saved") return { source, tone: "past", title: "SAVED AI EXECUTION", text: `${past} No new model calls are being made.` };
  return { source, tone: "ai", title: "LIVE AI EXECUTION", text: finished ? "Real AI decisions, made for this run. It has finished." : "Real AI decisions, being made for this run. The shop is simulated." };
}

const TONES: Record<RunLabel["tone"], string> = {
  ai: "bg-[#17452f] text-white",
  past: "bg-[#f5c04f] text-[#1b1406]",
  rules: "bg-[#dfe5ea] text-[#17324d]",
  fallback: "bg-[#8f2d12] text-white",
};

export function RunBadge({ sim, controls = true, className = "" }: { sim: Simulation; controls?: boolean; className?: string }) {
  const label = runLabel(sim);
  if (!label) return null;
  const button = "flex items-center gap-1.5 rounded-md border border-current px-2.5 py-1 font-medium hover:bg-black/10";
  return (
    <div
      role={controls ? "status" : undefined}
      data-source={label.source}
      data-tone={label.tone}
      title={sim.recording ? `Run ${sim.recording.id}, started ${sim.recording.startedAt}` : undefined}
      className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg px-4 py-2 text-sm ${TONES[label.tone]} ${className}`}
    >
      <strong className="tracking-wide">{label.title}</strong>
      <span className="min-w-0">{label.text}</span>
      {label.source === "recording" && controls && (
        <span className="flex gap-2">
          {sim.phase === "running" && (
            <button type="button" onClick={sim.togglePause} className={button}>
              {sim.paused ? <Play aria-hidden="true" className="size-3.5" /> : <Pause aria-hidden="true" className="size-3.5" />}
              {sim.paused ? "Resume" : "Pause"}
            </button>
          )}
          <button type="button" onClick={sim.playAgain} className={button}>
            <RotateCcw aria-hidden="true" className="size-3.5" /> Play again
          </button>
        </span>
      )}
    </div>
  );
}
