import { AGENTS } from "@/lib/agents/definitions";
import { TOOL_LABELS, toolLabel } from "@/lib/tools/labels";
import type { AgentRole, BusinessState, ExecutionEvent, Strategy } from "@/types/domain";
import { ACTOR_NAMES } from "../labels";
import type { Phase } from "../dashboard/use-simulation";
import { Scene } from "./scenes";

interface RoomView {
  working: boolean;
  status: string;
  tone: "idle" | "busy" | "error" | "done";
  decision: string | null;
  tools: number;
}

const FLOORS: AgentRole[][] = [
  ["finance", "verification", "procurement"],
  ["inventory", "operations"],
];
const ROOMS = FLOORS.flat();

/** Rebuilds what every room shows from the event log and nothing else. */
export function roomsFrom(events: ExecutionEvent[], running: boolean): Record<AgentRole, RoomView> {
  const rooms = Object.fromEntries(
    ROOMS.map((role) => [role, { working: false, status: "Waiting", tone: "idle", decision: null, tools: 0 }]),
  ) as unknown as Record<AgentRole, RoomView>;
  let active: AgentRole | null = null;

  const focus = (role: AgentRole) => {
    if (active && active !== role) {
      rooms[active].working = false;
      if (rooms[active].tone === "busy") rooms[active].tone = "done";
    }
    active = role;
    rooms[role].working = true;
    rooms[role].tone = "busy";
  };

  for (const event of events) {
    switch (event.type) {
      case "agent_activated":
        if (event.actor !== "solo" && event.actor !== "rules") {
          focus(event.actor);
          rooms[event.actor].status = event.reason;
        }
        break;
      case "decision":
        if (event.actor !== "solo" && event.actor !== "rules") rooms[event.actor].decision = event.summary;
        break;
      case "tool_call":
      case "tool_result":
      case "tool_error": {
        // Single-agent and rule-based runs light up the department whose job it is.
        const role: AgentRole | undefined =
          event.actor === "solo" || event.actor === "rules" ? TOOL_LABELS[event.tool]?.room : event.actor;
        if (!role) break;
        focus(role);
        const room = rooms[role];
        if (event.type === "tool_call") {
          room.tools += 1;
          room.status = `${toolLabel(event.tool)}…`;
        } else if (event.type === "tool_result") {
          room.status = event.summary;
        } else {
          room.status = event.message;
          room.tone = "error";
        }
        break;
      }
    }
  }
  if (!running)
    for (const role of ROOMS) {
      rooms[role].working = false;
      if (rooms[role].tone === "busy") rooms[role].tone = "done";
    }
  return rooms;
}

const TONES: Record<RoomView["tone"], { label: string; dot: string }> = {
  idle: { label: "Idle", dot: "bg-line" },
  busy: { label: "Working", dot: "bg-chaos" },
  error: { label: "Problem", dot: "bg-bad" },
  done: { label: "Acted", dot: "bg-good" },
};

export function Office({
  business,
  events,
  phase,
  strategy,
  sign,
}: {
  business: BusinessState;
  events: ExecutionEvent[];
  phase: Phase;
  strategy: Strategy | null;
  sign: { text: string; tone: string };
}) {
  const rooms = roomsFrom(events, phase === "running");
  const lastReport = events.findLast((e) => e.type === "verification");
  const passed = lastReport?.type === "verification" ? lastReport.report.outcome === "recovered" : null;
  const lone = strategy === "solo" || strategy === "rules" ? strategy : null;
  const loneDecision = lone && events.findLast((e) => e.type === "decision" && e.actor === lone);

  return (
    <section id="office" aria-label="The office" className="scroll-mt-4">
      <div className="mx-auto flex w-fit flex-col items-center" aria-live="polite">
        <p className={`rounded-t-md border-2 border-b-0 border-ink bg-white px-5 py-1.5 text-sm font-semibold ${sign.tone}`}>
          {sign.text}
        </p>
      </div>
      <div className="h-2.5 rounded-t-md bg-ink" />
      <div className="border-x-[6px] border-ink bg-ink">
        {FLOORS.map((floor, index) => (
          <div
            key={index}
            className={`grid gap-1.5 pb-1.5 ${index === 0 ? "grid-cols-2 sm:grid-cols-3 max-sm:[&>*:last-child]:col-span-2" : "grid-cols-2"}`}
          >
            {floor.map((role) => {
              const room = rooms[role];
              const agent = AGENTS[role];
              const tone = TONES[room.tone];
              return (
                <article
                  key={role}
                  className={`flex min-w-0 flex-col transition-colors duration-300 ${room.working ? "bg-lit" : "bg-white"}`}
                >
                  <div className={`transition-colors duration-300 ${room.working ? "bg-glow" : "bg-wall"} ${room.tone === "error" ? "room-shake" : ""}`}>
                    <Scene role={role} business={business} working={room.working} passed={passed} />
                  </div>
                  <div className="flex min-h-28 flex-1 flex-col gap-1 p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                      <h3 className="font-semibold" title={agent.department}>{ACTOR_NAMES[role]}</h3>
                      <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                        <span className={`size-2 rounded-full ${tone.dot}`} />
                        {tone.label}
                      </span>
                    </div>
                    <p className={`line-clamp-2 text-sm [overflow-wrap:anywhere] ${room.tone === "idle" ? "text-muted" : ""}`}>
                      {room.tone === "idle" ? agent.mission : room.status}
                    </p>
                    {room.decision && (
                      <p className="mt-auto line-clamp-2 text-xs text-muted" title={room.decision}>
                        Decided: {room.decision}
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ))}
      </div>
      <div className="h-1.5 rounded-b-sm bg-ink" />
      {lone && (
        <p className="mt-3 text-sm text-muted">
          {lone === "solo"
            ? "One AI agent is doing every job. Rooms light up for the department it is standing in for."
            : "Fixed rules are doing every job, with no AI. Rooms light up for the department each step belongs to."}
          {loneDecision?.type === "decision" && <span className="block text-ink">{loneDecision.summary}</span>}
        </p>
      )}
    </section>
  );
}
