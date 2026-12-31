"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createInitialState } from "@/lib/simulation/seed";
import type { RunRequest } from "@/lib/validation/run-request";
import type { BusinessState, ExecutionEvent, RunRecord, SimulationSession } from "@/types/domain";
import type { StreamMessage } from "@/types/stream";

export type Phase = "idle" | "starting" | "running" | "finished";

interface View {
  phase: Phase;
  sessionId: string | null;
  business: BusinessState;
  incident: SimulationSession["incident"];
  events: ExecutionEvent[];
  error: string | null;
  saved: boolean;
  /** Set while showing a benchmark recording instead of a live run. */
  recording: RunRecord | null;
  /** True when a finished run was opened from its link. */
  reopened: boolean;
}

const fresh = (): View => ({
  phase: "idle",
  sessionId: null,
  business: createInitialState(),
  incident: null,
  events: [],
  error: null,
  saved: true,
  recording: null,
  reopened: false,
});

/** Bursts of events are spaced out so people can follow them. Nothing is altered. */
const PACE: Partial<Record<ExecutionEvent["type"], number>> = {
  agent_activated: 350,
  decision: 600,
  handoff: 500,
  tool_call: 110,
  tool_result: 170,
  tool_error: 450,
  fallback: 800,
};

function apply(view: View, message: StreamMessage): View {
  switch (message.kind) {
    case "session":
      return {
        ...fresh(),
        recording: view.recording,
        phase: "running",
        sessionId: message.session.id,
        business: message.session.state,
        incident: message.session.incident,
      };
    case "event":
      return {
        ...view,
        events: [...view.events, message.event],
        business: message.state ?? view.business,
      };
    case "done":
      return { ...view, phase: "finished", saved: message.saved };
    case "error":
      return { ...view, phase: "finished", error: message.message };
  }
}

/** Changes parts of the address and keeps the rest, so a chosen view survives a new run. */
export function updateAddress(changes: Record<string, string | null>) {
  const address = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) address.delete(key);
    else address.set(key, value);
  }
  const query = address.toString();
  window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
}

const setAddress = (id: string | null, kind: "session" | "recording" = "session") =>
  updateAddress({ session: null, recording: null, ...(id ? { [kind]: id } : {}) });

export function useSimulation() {
  const [view, setView] = useState<View>(fresh);
  const queue = useRef<StreamMessage[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [paused, setPaused] = useState(false);
  const held = useRef(false);
  const watching = useRef<string | null>(null);
  /** Above 1, events are shown more slowly. */
  const pace = useRef(1);
  /** Rises with each start or reset, so late messages from an old run are dropped. */
  const generation = useRef(0);

  const drain = useCallback(function next() {
    timer.current = null;
    const message = queue.current.shift();
    if (!message) return;
    setView((current) => apply(current, message));
    const pause = message.kind === "event" ? (PACE[message.event.type] ?? 150) * pace.current : 0;
    timer.current = setTimeout(next, pause);
  }, []);

  const stop = useCallback(() => {
    generation.current += 1;
    queue.current = [];
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    held.current = false;
    setPaused(false);
  }, []);

  useEffect(
    () => () => {
      generation.current += 1;
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const start = useCallback(
    async (request: RunRequest) => {
      stop();
      const mine = generation.current;
      setView({ ...fresh(), phase: "starting" });
      const abandon = (error: string) => {
        if (mine === generation.current) setView((v) => ({ ...v, phase: v.events.length ? "finished" : "idle", error }));
      };
      let ended = false;
      const push = (line: string) => {
        if (!line || mine !== generation.current) return;
        const message = JSON.parse(line) as StreamMessage;
        if (message.kind === "session") setAddress(message.session.id);
        if (message.kind === "done" || message.kind === "error") ended = true;
        queue.current.push(message);
        if (!timer.current) drain();
      };
      try {
        const response = await fetch("/api/runs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(request),
        });
        if (!response.ok || !response.body) {
          const body = (await response.json().catch(() => null)) as { error?: string } | null;
          return abandon(body?.error ?? "The run could not start. Try again.");
        }
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let rest = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const lines = (rest + value).split("\n");
          rest = lines.pop()!;
          lines.forEach(push);
        }
        push(rest);
        if (!ended) push(JSON.stringify({ kind: "error", message: "The connection closed early. Reload the page to see the saved result." }));
      } catch {
        abandon("The connection was lost. Reload the page to see what was saved.");
      }
    },
    [drain, stop],
  );

  /** Plays a benchmark recording through the same view as a live run. */
  const watch = useCallback(
    async (name: string) => {
      stop();
      const mine = generation.current;
      setView({ ...fresh(), phase: "starting" });
      try {
        const [response, { replayRun }] = await Promise.all([
          fetch(`/api/recordings/${encodeURIComponent(name)}`),
          import("@/lib/benchmarks/replay"),
        ]);
        if (!response.ok) throw new Error();
        const recording = (await response.json()) as RunRecord;
        const { messages } = await replayRun(recording);
        if (mine !== generation.current) return;
        setAddress(name, "recording");
        watching.current = name;
        setView((v) => ({ ...v, recording }));
        queue.current = messages;
        drain();
      } catch {
        if (mine !== generation.current) return;
        setAddress(null);
        setView({ ...fresh(), error: "That recording could not be loaded." });
      }
    },
    [drain, stop],
  );

  const reset = useCallback(() => {
    stop();
    setAddress(null);
    setView(fresh());
  }, [stop]);

  /** Holds or continues a recording. Live runs keep going on the server, so they are never held. */
  const togglePause = useCallback(() => {
    held.current = !held.current;
    setPaused(held.current);
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!held.current) drain();
  }, [drain]);

  const playAgain = useCallback(() => {
    if (watching.current) void watch(watching.current);
  }, [watch]);

  const setPace = useCallback((times: number) => {
    pace.current = times;
  }, []);

  /** Shows everything received so far at once. */
  const skip = useCallback(() => {
    held.current = false;
    setPaused(false);
    const waiting = queue.current.splice(0);
    setView((current) => waiting.reduce(apply, current));
  }, []);

  // A shared or reloaded address shows the saved run.
  useEffect(() => {
    const address = new URLSearchParams(window.location.search);
    const name = address.get("recording");
    if (name) {
      void watch(name);
      return;
    }
    const id = address.get("session");
    if (!id) return;
    const mine = generation.current;
    fetch(`/api/sessions/${encodeURIComponent(id)}`)
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const session = (await response.json()) as SimulationSession;
        if (mine !== generation.current) return;
        const run = session.runs.at(-1);
        setView({
          ...fresh(),
          phase: "finished",
          reopened: true,
          sessionId: session.id,
          business: session.state,
          incident: session.incident,
          events: run?.events ?? [],
          error: run?.status === "finished" ? null : "This run did not finish. You are seeing the last saved step.",
        });
      })
      .catch(() => {
        if (mine !== generation.current) return;
        setAddress(null);
        setView((v) => ({ ...v, error: "That saved run no longer exists. Here is a new shop." }));
      });
  }, [watch]);

  return { ...view, paused, start, watch, togglePause, playAgain, reset, skip, setPace };
}

export type Simulation = ReturnType<typeof useSimulation>;
