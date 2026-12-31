import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findTarget, walk } from "@/lib/immersive/movement";
import { EYE_HEIGHT, OBSTACLES, OFFICE, REACH, SPAWN, TARGETS, VIEWPOINTS, type Pose, type TargetId } from "@/lib/immersive/office-config";
import { agentVisuals, departmentOf, handoffs } from "@/lib/immersive/state-adapter";
import { AGENT_ROLES, type ExecutionEvent, type RunRecord } from "@/types/domain";

const look = ({ x, z, yaw, pitch }: Pose) =>
  findTarget([x, EYE_HEIGHT, z], [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], TARGETS, OBSTACLES, REACH);
const free = (p: Pose) => {
  const q = walk(p.x, p.z, 0.01, 0.01, OBSTACLES);
  return q.x !== p.x && q.z !== p.z;
};
const run = (name: string): RunRecord => JSON.parse(readFileSync(`docs/evidence/runs/${name}.json`, "utf8"));

describe("walking", () => {
  it("cannot leave the building, even in one huge slow frame", () => {
    for (let a = 0; a < 64; a += 1) {
      const angle = (a / 64) * Math.PI * 2;
      const { x, z } = walk(SPAWN.x, SPAWN.z, Math.cos(angle) * 200, Math.sin(angle) * 200, OBSTACLES);
      expect(Math.abs(x)).toBeLessThan(OFFICE.halfWidth);
      expect(z).toBeLessThan(OFFICE.front);
      expect(z).toBeGreaterThan(OFFICE.back);
    }
  });
  it("covers the same ground whatever the frame rate", () => {
    let slow = { x: 0, z: 9 };
    let fast = { x: 0, z: 9 };
    for (let i = 0; i < 10; i += 1) slow = walk(slow.x, slow.z, 0, -0.3, OBSTACLES);
    for (let i = 0; i < 120; i += 1) fast = walk(fast.x, fast.z, 0, -0.025, OBSTACLES);
    expect(fast.z).toBeCloseTo(slow.z, 5);
  });
  it("slides along a wall instead of sticking", () => {
    const p = walk(10.4, 3, 2, -1, [OBSTACLES[3]]);
    expect(p.z).toBeCloseTo(2);
    expect(p.x).toBeLessThan(OFFICE.halfWidth);
  });
});

describe("targets", () => {
  it.each(Object.keys(VIEWPOINTS) as TargetId[])("%s can be used from its viewpoint, which is clear floor", (id) => {
    expect(free(VIEWPOINTS[id])).toBe(true);
    expect(look(VIEWPOINTS[id])).toBe(id);
  });
  it("starts on clear floor", () => expect(free(SPAWN)).toBe(true));
  it("cannot be used through a solid wall", () => {
    // Behind the inventory back wall, looking toward the inventory agent.
    expect(findTarget([-7.4, 1.3, -2.4], [0, 0, 1], TARGETS, OBSTACLES, REACH)).toBeNull();
  });
});

describe("agent status comes from events", () => {
  it("is idle with no events", () => {
    for (const agent of Object.values(agentVisuals([], false))) expect(agent).toMatchObject({ status: "idle", toolCalls: 0, seq: -1 });
  });

  it.each(readdirSync("docs/evidence/runs").filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)))("%s: counts match the log at every step", (name) => {
    const { events } = run(name);
    const final = agentVisuals(events, false);
    const calls = events.filter((e) => e.type === "tool_call").length;
    expect(Object.values(final).reduce((n, a) => n + a.toolCalls, 0)).toBe(calls);
    const retries = events.filter((e) => (e.type === "tool_error") && e.willRetry).length;
    expect(Object.values(final).reduce((n, a) => n + a.retries, 0)).toBe(retries);
    for (let i = 1; i <= events.length; i += 1) {
      const busy = Object.values(agentVisuals(events.slice(0, i), true)).filter((a) => ["thinking", "working", "approval", "communicating", "retry"].includes(a.status));
      expect(busy.length).toBeLessThanOrEqual(1);
    }
    const passed = events.findLast((e) => e.type === "verification");
    expect(final.verification.status).toBe(passed?.type === "verification" && passed.report.outcome === "recovered" ? "done" : "failed");
  });

  it("shows only real messages between two different agents", () => {
    const { events } = run("supplier_cancellation-team-1");
    const shown = handoffs(events);
    expect(shown.length).toBeGreaterThan(0);
    for (const h of shown) {
      expect(h.from).not.toBe(h.to);
      expect(events.find((e) => e.seq === h.seq)).toMatchObject({ type: "handoff", message: h.message });
    }
    expect(handoffs(run("supplier_cancellation-solo-1").events)).toEqual([]);
  });

  it("gives a lone agent's tool calls to the department whose job it is", () => {
    const { events } = run("supplier_cancellation-solo-1");
    const rooms = new Set(events.map((e: ExecutionEvent) => departmentOf(e)).filter(Boolean));
    expect(rooms.size).toBeGreaterThan(2);
    for (const room of rooms) expect(AGENT_ROLES).toContain(room);
  });
});
