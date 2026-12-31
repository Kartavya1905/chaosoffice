"use client";

import { ArrowRight, Check, Lightbulb, Play, RotateCcw, ShieldCheck, Shuffle, TriangleAlert, Workflow, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { toolLabel } from "@/lib/tools/labels";
import type { ExecutionEvent } from "@/types/domain";
import { ACTOR_NAMES, OUTCOMES, STRATEGY_NAMES } from "../labels";

interface Row {
  icon: LucideIcon;
  tone: string;
  title: string;
  body?: string;
  facts?: string[];
}

export function describe(event: ExecutionEvent): Row | null {
  switch (event.type) {
    case "run_started":
      return { icon: Play, tone: "text-ink", title: `${STRATEGY_NAMES[event.strategy]} called in`, body: event.model ? `Model: ${event.model}` : "No AI model is used" };
    case "agent_activated":
      return { icon: Workflow, tone: "text-ink", title: `${ACTOR_NAMES[event.actor]} starts`, body: event.reason };
    case "decision":
      return { icon: Lightbulb, tone: "text-warn", title: event.source === "model" ? `${ACTOR_NAMES[event.actor]} decided` : "Rule applied", body: event.summary, facts: event.model ? [...event.evidence, `Model: ${event.model}`] : event.evidence };
    case "handoff":
      return { icon: ArrowRight, tone: "text-ink", title: `${ACTOR_NAMES[event.from]} to ${ACTOR_NAMES[event.to]}`, body: event.message };
    case "tool_call":
      return null; // Its result or error says the same thing with an outcome.
    case "tool_result":
      return {
        icon: event.attempt > 1 ? RotateCcw : Check,
        tone: "text-good",
        title: toolLabel(event.tool) + (event.attempt > 1 ? `, worked on try ${event.attempt}` : "") + (event.replayed ? " (already done)" : ""),
        body: event.summary,
      };
    case "tool_error":
      return { icon: event.willRetry ? RotateCcw : X, tone: "text-bad", title: `${toolLabel(event.tool)} ${event.willRetry ? "failed, trying again" : "refused"}`, body: event.message };
    case "model_error":
      return { icon: TriangleAlert, tone: "text-bad", title: event.willRetry ? `AI model did not answer, asking again${event.attempt ? ` (try ${event.attempt} of ${event.maxAttempts})` : ""}` : "AI model did not answer", body: event.message };
    case "model_switch":
      return { icon: Shuffle, tone: "text-warn", title: "Backup AI model answered", body: `${event.model} took over. ${event.skipped.map((s) => `${s.model}: ${s.reason}`).join(". ")}` };
    case "fallback":
      return { icon: TriangleAlert, tone: "text-bad", title: "Fixed rules take over", body: event.message };
    case "verification": {
      const failed = event.report.checks.filter((c) => !c.passed);
      return {
        icon: ShieldCheck,
        tone: failed.length ? "text-bad" : "text-good",
        title: event.final ? "Final independent check" : "Independent check",
        body: failed.length ? `${failed.length} of ${event.report.checks.length} failed: ${failed.map((c) => c.detail).join("; ")}` : `All ${event.report.checks.length} checks passed`,
      };
    }
    case "run_finished":
      return { icon: ShieldCheck, tone: OUTCOMES[event.outcome].tone, title: OUTCOMES[event.outcome].title, body: event.reason };
  }
}

interface Props {
  events: ExecutionEvent[];
  running: boolean;
  onSkip: () => void;
  height?: string;
}

export function Feed({ events, running, onSkip, height = "h-[28rem] lg:h-[46rem]" }: Props) {
  const list = useRef<HTMLOListElement>(null);
  const follow = useRef(true);
  const lastTop = useRef(0);
  useEffect(() => {
    if (follow.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [events.length]);

  return (
    <section aria-labelledby="feed" className="flex min-h-0 flex-col">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="feed" className="text-lg font-semibold">What is happening</h2>
        {running && (
          <button type="button" onClick={onSkip} className="text-sm underline underline-offset-4 hover:text-chaos">
            Skip ahead
          </button>
        )}
      </div>
      <ol
        ref={list}
        tabIndex={0}
        aria-label="Execution log"
        onScroll={(e) => {
          const el = e.currentTarget;
          // Only an upward scroll by the reader pauses following.
          if (el.scrollTop < lastTop.current - 1) follow.current = false;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 40) follow.current = true;
          lastTop.current = el.scrollTop;
        }}
        className={`${height} overflow-y-auto rounded-md border border-line bg-white`}
      >
        {events.length === 0 && (
          <li className="p-4 text-sm text-muted">
            {running ? "Waiting for the first decision." : "Every decision, tool call, error and check will appear here as it happens."}
          </li>
        )}
        {events.map((event) => {
          const row = describe(event);
          if (!row) return null;
          const Icon = row.icon;
          const starts = event.type === "agent_activated";
          return (
            <li key={event.seq} className={`flex gap-3 px-3 py-2 text-sm ${starts ? "border-t border-line bg-paper" : ""}`}>
              <Icon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${row.tone}`} />
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <p className="flex justify-between gap-2 font-medium">
                  <span>{row.title}</span>
                  <span className="shrink-0 text-xs font-normal tabular-nums text-muted">{(event.at / 1000).toFixed(1)} s</span>
                </p>
                {row.body && <p className="leading-snug text-muted">{row.body}</p>}
                {row.facts && row.facts.length > 0 && (
                  <ul className="mt-1 list-disc pl-4 text-xs text-muted">
                    {row.facts.map((fact, i) => (
                      <li key={i}>{fact}</li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
