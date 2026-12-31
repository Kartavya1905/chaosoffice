import { describe, expect, it, vi } from "vitest";
import { decide } from "@/lib/agents/decide";
import { describeState } from "@/lib/agents/prompt";
import { DEFAULT_LIMITS, RunContext } from "@/lib/orchestration/context";
import { ModelError, type ModelErrorKind } from "@/lib/providers/provider";
import { neededBy, reservableTogether } from "@/lib/simulation/queries";
import type { ExecutionEvent, RunRecord } from "@/types/domain";
import { makeSession, toolbox } from "../helpers";

describe("what agents are told", () => {
  it("only calls orders reservable that fit the stock together", () => {
    const { state } = makeSession(["supplier_cancellation"]);
    // 4 backpacks: the first order takes 3, so the next backpack orders do not fit.
    expect([...reservableTogether(state)]).toEqual(["ORD-1002", "ORD-1001", "ORD-1003", "ORD-1006"]);
  });

  it("every order it calls reservable can really be reserved", async () => {
    for (const kind of ["supplier_cancellation", "demand_surge", "inventory_shortage", "budget_cut"] as const) {
      const { state } = makeSession([kind]);
      const tools = toolbox(state);
      for (const orderId of reservableTogether(state)) expect((await tools.use("inventory", "reserve_inventory", { orderId })).ok).toBe(true);
    }
  });

  it("states when missing units are needed", () => {
    const { state } = makeSession(["supplier_cancellation"]);
    expect(neededBy(state, "backpack")).toEqual([
      { orderId: "ORD-1005", units: 3, byHour: 32 },
      { orderId: "ORD-1008", units: 2, byHour: 72 },
    ]);
  });

  it("warns Operations not to wait while something is still short", () => {
    const { state } = makeSession(["budget_cut"]);
    expect(describeState(state, "operations")).toContain("NOT ready to wait yet");
    expect(describeState(state, "solo")).toContain("NOT ready to wait yet");
  });
});

describe("asking a model that fails", () => {
  const attempt = async (kind: ModelErrorKind, slowMs = 0) => {
    const { session, incident } = makeSession(["budget_cut"]);
    const complete = vi.fn(async () => {
      if (slowMs) await new Promise((r) => setTimeout(r, slowMs));
      throw new ModelError(kind, "no");
    });
    const events: ExecutionEvent[] = [];
    const run = new RunContext(session, { incident, events: [] } as unknown as RunRecord, { model: "m", complete }, { ...DEFAULT_LIMITS, modelTimeoutMs: slowMs || 20_000 }, (e) => events.push(e), async () => {});
    await expect(decide(run, "inventory", "x")).rejects.toMatchObject({ kind });
    return { calls: complete.mock.calls.length, events };
  };

  it.each(["auth", "config", "quota"] as const)("does not repeat a permanent %s failure", async (kind) => {
    const { calls, events } = await attempt(kind);
    expect(calls).toBe(1);
    expect(events).toMatchObject([{ type: "model_error", willRetry: false }]);
  });

  it("repeats a passing failure at most twice and says which try is next", async () => {
    const { calls, events } = await attempt("unavailable");
    expect(calls).toBe(3);
    expect(events[0]).toMatchObject({ willRetry: true, attempt: 2, maxAttempts: 3 });
  });

  it("gives up early when each try is slow, so the shop is not frozen", async () => {
    expect((await attempt("timeout", 60)).calls).toBeLessThan(3);
  });
});
