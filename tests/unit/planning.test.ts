import { describe, expect, it, vi } from "vitest";
import { decide } from "@/lib/agents/decide";
import { describeState } from "@/lib/agents/prompt";
import { DEFAULT_LIMITS, RunContext } from "@/lib/orchestration/context";
import { ModelError, type ModelErrorKind } from "@/lib/providers/provider";
import { missedBy, neededBy, offersFor, reservableTogether, shownHealth } from "@/lib/simulation/queries";
import { createInitialState } from "@/lib/simulation/seed";
import { runLabel } from "@/components/RunBadge";
import type { BusinessState, DisruptionKind, ExecutionEvent, RunRecord } from "@/types/domain";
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

describe("deadlines and suppliers", () => {
  const propose = (state: Parameters<typeof toolbox>[0], supplierId: string, quantity: number) =>
    toolbox(state).use("procurement", "propose_purchase", { supplierId, productId: "backpack", quantity });

  it("names who can deliver in time and how late the others are", () => {
    const { state } = makeSession(["supplier_cancellation"]);
    expect(describeState(state, "procurement")).toContain(
      "3 backpack by hour 32 (ORD-1005). Suppliers in time: harbor (hour 8). Too late: brightline (4 h late)",
    );
  });

  it("warns Finance before a late purchase is approved", async () => {
    const { state } = makeSession(["supplier_cancellation"]);
    await propose(state, "brightline", 5);
    const po = state.purchaseOrders.at(-1)!;
    expect(missedBy(state, po.id)).toEqual([{ orderId: "ORD-1005", units: 3, byHour: 32 }]);
    expect(describeState(state, "finance")).toContain("TOO LATE for 3 units for ORD-1005, due hour 32, suppliers in time: harbor");
  });

  it("does not warn about a slow purchase that only covers later orders", async () => {
    const { state } = makeSession(["supplier_cancellation"]);
    await propose(state, "harbor", 3);
    await propose(state, "brightline", 2);
    for (const po of state.purchaseOrders.slice(-2)) expect(missedBy(state, po.id)).toEqual([]);
  });

  it("follows the numbers, not the names", () => {
    const { state } = makeSession(["supplier_cancellation"]);
    for (const s of state.suppliers) for (const o of s.offers) o.leadTimeHours = s.id === "harbor" ? 50 : 10;
    state.orders.find((o) => o.id === "ORD-1005")!.dueAtHour = 20;
    expect(describeState(state, "procurement")).toContain("3 backpack by hour 24 (ORD-1002). Suppliers in time: brightline (hour 10). Too late: harbor (26 h late)");
  });

  it("does not call a shop healthy while its incident is open", async () => {
    const { state } = makeSession(["budget_cut"]);
    expect(shownHealth(createInitialState(), true).level).toBe("recovering");
    expect(shownHealth(createInitialState(), false).level).toBe("healthy");
    expect(shownHealth(state, true).level).toBe("disrupted");
  });
});

describe("what the run label claims", () => {
  const started = (strategy: "team" | "rules") => ({ type: "run_started", strategy, model: "m", title: "t" }) as unknown as ExecutionEvent;
  const fallback = { type: "fallback", actor: "rules", message: "x" } as unknown as ExecutionEvent;
  const recording = { id: "9db01d57-aaaa", strategy: "team", startedAt: "2026-12-31T10:15:15Z" } as unknown as RunRecord;
  const view = { phase: "running" as const, recording: null, reopened: false };

  it("never calls a recording, a script or a fallback live AI", () => {
    expect(runLabel({ ...view, events: [] })).toBeNull();
    expect(runLabel({ ...view, events: [started("team")] })?.title).toBe("LIVE AI EXECUTION");
    expect(runLabel({ ...view, events: [started("rules")] })?.title).toBe("FIXED-RULE SIMULATION");
    expect(runLabel({ ...view, events: [started("team"), fallback] })?.title).toBe("FALLBACK ACTIVE");
    expect(runLabel({ ...view, reopened: true, phase: "finished", events: [started("team")] })?.title).toBe("SAVED AI EXECUTION");
    const label = runLabel({ ...view, phase: "finished", recording, events: [started("team")] });
    expect(label).toMatchObject({ title: "RECORDED AI EXECUTION", source: "recording" });
    expect(label?.text).toContain("No new model calls are being made. Recorded on 31 December 2026, run 9db01d57");
  });
});

describe("the cheapest way to save every order", () => {
  /** Tries every split of units over the suppliers and keeps the cheapest that leaves no order short. */
  const cheapestCents = (state: BusinessState) =>
    state.inventory.reduce((total, { productId }) => {
      const offers = offersFor(state, productId);
      const units = neededBy(state, productId).reduce((sum, need) => sum + need.units, 0);
      let best = Infinity;
      const buy = (i: number, left: number, cost: number, plan: number[]) => {
        if (cost >= best) return;
        if (i < offers.length) {
          for (let n = 0; n <= Math.min(left, offers[i].units); n += 1) buy(i + 1, left - n, cost + n * offers[i].unitCostCents, [...plan, n]);
          return;
        }
        const placed = plan.flatMap((quantity, k) =>
          quantity ? [{ ...state.purchaseOrders[0], id: `X${k}`, productId, quantity, status: "ordered" as const, arrivesAtHour: offers[k].arrivesAt }] : [],
        );
        if (!neededBy({ ...state, purchaseOrders: [...state.purchaseOrders, ...placed] }, productId).length) best = cost;
      };
      buy(0, units, 0, []);
      return total + best;
    }, 0);
  const cost = (kinds: DisruptionKind[]) => cheapestCents(makeSession(kinds).state);

  it("fits the $450 budget after a cancelled supplier, but not when lamps are lost as well", () => {
    expect(cost(["supplier_cancellation"])).toBe(37_900);
    expect(cost(["supplier_cancellation", "api_timeout"])).toBe(53_300);
  });
});
