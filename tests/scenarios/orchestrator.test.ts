import { describe, expect, it, vi } from "vitest";
import { DEFAULT_LIMITS, type RunLimits } from "@/lib/orchestration/context";
import { runRecovery } from "@/lib/orchestration/orchestrator";
import { pendingWork } from "@/lib/orchestration/routing";
import { ModelError, type ModelProvider } from "@/lib/providers/provider";
import { canReserve, findDuplicates } from "@/lib/simulation/queries";
import type { BusinessState, DisruptionKind } from "@/types/domain";
import { makeSession, scriptedModel } from "../helpers";

const none = { to: "none", message: "" };
const turn = (toolCalls: unknown[] = [], handoff: unknown = none) => ({ summary: "Test decision", evidence: [], toolCalls, handoff });
const call = (tool: string, args: unknown = {}) => ({ tool, args });

/** A competent agent for each role, reading live state. Exercises orchestration, not AI quality. */
const competent = (state: BusinessState) =>
  scriptedModel(({ system }) => {
    const role = /You are the (\w+) Agent/.exec(system)?.[1];
    const purchases = (status: string) => state.purchaseOrders.filter((po) => po.status === status);
    switch (role) {
      case "Inventory": {
        const next = state.orders.filter((o) => canReserve(state, o)).sort((a, b) => a.dueAtHour - b.dueAtHour);
        return turn(next.map((o) => call("reserve_inventory", { orderId: o.id })));
      }
      case "Operations": {
        const ready = state.orders.filter((o) => o.status === "reserved");
        if (ready.length) return turn(ready.map((o) => call("fulfill_order", { orderId: o.id })));
        const first = purchases("ordered").sort((a, b) => a.arrivesAtHour! - b.arrivesAtHour!)[0];
        return turn(first ? [call("receive_delivery", { purchaseOrderId: first.id })] : []);
      }
      case "Finance":
        return turn([
          ...findDuplicates(state).map((t) => call("reverse_duplicate", { transactionId: t.id })),
          ...purchases("proposed").map((po) => call("review_spending", { purchaseOrderId: po.id, decision: "approve", reason: "Needed" })),
        ]);
      case "Procurement": {
        const approved = purchases("approved");
        if (approved.length) return turn(approved.map((po) => call("execute_purchase", { purchaseOrderId: po.id })));
        return turn([
          call("propose_purchase", { supplierId: "harbor", productId: "backpack", quantity: 5 }),
          call("propose_purchase", { supplierId: "brightline", productId: "lamp", quantity: 8 }),
        ]);
      }
      default:
        return turn([call("run_verification")]);
    }
  });

function start(
  kinds: DisruptionKind[],
  makeProvider: (state: BusinessState) => ModelProvider | null,
  options: { limits?: Partial<RunLimits>; allowFallback?: boolean; strategy?: "team" | "solo" } = {},
) {
  const { session, incident, state } = makeSession(kinds);
  const wait = vi.fn(async () => {});
  const result = runRecovery({
    session,
    incident,
    strategy: options.strategy ?? "team",
    provider: makeProvider(state),
    limits: { ...DEFAULT_LIMITS, ...options.limits },
    allowFallback: options.allowFallback ?? false,
    wait,
  });
  return { result, session, state, wait };
}

describe("team orchestration", () => {
  it("recovers a cancelled supplier through all five agents", async () => {
    const { result } = start(["supplier_cancellation"], competent);
    const run = await result;
    expect(run.outcome).toBe("recovered");
    expect(run.metrics!.spentCents).toBe(39_900);
    const actors = new Set(run.events.flatMap((e) => (e.type === "agent_activated" ? [e.actor] : [])));
    expect(actors.size).toBe(5);
  });

  it("orders agents by incident instead of a fixed sequence", async () => {
    const first = async (kind: DisruptionKind) => {
      const run = await start([kind], competent).result;
      return run.events.flatMap((e) => (e.type === "agent_activated" ? [e.actor] : []));
    };
    const [supplier, duplicate] = await Promise.all([first("supplier_cancellation"), first("duplicate_transaction")]);
    expect(supplier[0]).toBe("inventory");
    expect(duplicate[0]).toBe("finance");
    expect(duplicate).not.toContain("procurement");
  });

  it("does not receive a delivery while more urgent work remains", () => {
    const { state } = makeSession(["demand_surge"]);
    expect(pendingWork(state).at(-1)).toMatchObject({ role: "operations", reason: "2 deliveries to receive" });
  });
});

describe("agents that misbehave", () => {
  it("ignores a false claim of success", async () => {
    const run = await start(["supplier_cancellation"], () => scriptedModel(() => ({ ...turn(), summary: "Everything is recovered!" }))).result;
    expect(run.outcome).toBe("unresolved");
    expect(run.metrics!.ordersRecovered).toBe(0);
  });

  it("stops an agent that tries another role's tools", async () => {
    const { result, state } = start(["supplier_cancellation"], () =>
      scriptedModel(() => turn([call("review_spending", { purchaseOrderId: "PO-1", decision: "approve", reason: "x" })])),
    );
    const run = await result;
    const errors = run.events.flatMap((e) => (e.type === "tool_error" && e.actor !== "finance" ? [e.code] : []));
    expect(errors.length).toBeGreaterThan(0);
    expect(new Set(errors)).toEqual(new Set(["FORBIDDEN"]));
    expect(state.authorizations).toHaveLength(0);
  });

  it("gives the Verification agent at most two corrective rounds", async () => {
    const run = await start(["supplier_cancellation"], () => scriptedModel(() => turn([], { to: "procurement", message: "Try again" }))).result;
    const audits = run.events.filter((e) => e.type === "agent_activated" && e.actor === "verification");
    expect(audits.length).toBeLessThanOrEqual(3);
    expect(run.events.at(-1)).toMatchObject({ reason: "The agents stopped making progress with work still open" });
    expect(run.outcome).toBe("unresolved");
  });
});

describe("limits", () => {
  it.each([
    ["agent turns", { maxAgentTurns: 2 }],
    ["model calls", { maxModelCalls: 2 }],
    ["tokens", { maxTokens: 200 }],
    ["time", { maxDurationMs: 0 }],
  ])("stops on %s and never reports success", async (_, limits) => {
    const run = await start(["supplier_cancellation"], competent, { limits }).result;
    expect(run.outcome).not.toBe("recovered");
    expect(run.events.at(-1)).toMatchObject({ type: "run_finished", reason: expect.stringContaining("limit") });
  });
});

describe("model failures", () => {
  it("asks again after malformed output, then continues", async () => {
    let broken = true;
    const run = await start(["duplicate_transaction"], (state) => {
      const good = competent(state);
      return {
        model: "flaky",
        complete: (request) => {
          if (!broken) return good.complete(request);
          broken = false;
          return Promise.resolve({ text: "Sure! Here you go", tokens: 5 });
        },
      };
    }).result;
    expect(run.events.find((e) => e.type === "model_error")).toMatchObject({ willRetry: true });
    expect(run.outcome).toBe("recovered");
  });

  it("waits as long as a rate limit asks", async () => {
    let limited = true;
    const { result, wait } = start(["duplicate_transaction"], (state) => {
      const good = competent(state);
      return {
        model: "busy",
        complete: async (request) => {
          if (!limited) return good.complete(request);
          limited = false;
          throw new ModelError("rate_limit", "Slow down", 4_000);
        },
      };
    });
    expect((await result).outcome).toBe("recovered");
    expect(wait).toHaveBeenCalledWith(4_000);
  });

  const down: ModelProvider = {
    model: "down",
    complete: async () => {
      throw new ModelError("auth", "The model service refused the credentials");
    },
  };

  it("hands over to labelled rules when the model is down", async () => {
    const run = await start(["inventory_shortage"], () => down, { allowFallback: true }).result;
    expect(run.usedFallback).toBe(true);
    expect(run.events.some((e) => e.type === "fallback")).toBe(true);
    expect(run.events.every((e) => e.type !== "decision" || e.source === "rules")).toBe(true);
    expect(run.outcome).toBe("recovered");
  });

  it("fails openly when fallback is off", async () => {
    const run = await start(["inventory_shortage"], () => down).result;
    expect(run.outcome).toBe("unresolved");
    expect(run.usedFallback).toBe(false);
  });
});

it("a solo agent may use every tool and stops once it is idle", async () => {
  const run = await start(["supplier_cancellation"], () => scriptedModel(() => turn()), { strategy: "solo" }).result;
  expect(run.metrics!.agentTurns).toBe(8);
  expect(run.outcome).toBe("unresolved");
});
