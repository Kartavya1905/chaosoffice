import { describe, expect, it } from "vitest";
import { createInitialState } from "@/lib/simulation/seed";
import { operationalHealth } from "@/lib/simulation/queries";
import { checkConstraints } from "@/lib/verification/checks";
import { TOOLS, toolsFor } from "@/lib/tools/registry";
import { makeSession, toolbox } from "../helpers";

const approve = { decision: "approve", reason: "Needed" };

describe("starting state", () => {
  it("is healthy and satisfies every constraint", () => {
    const state = createInitialState();
    expect(operationalHealth(state)).toEqual({ level: "healthy", reasons: [] });
    state.purchaseOrders[0].status = "proposed";
    expect(operationalHealth(state)).toEqual({ level: "at_risk", reasons: ["1 purchase not placed yet"] });
    expect(checkConstraints(state).every((c) => c.passed)).toBe(true);
  });
});

describe("permissions", () => {
  it("lets each role use only its own tools", async () => {
    const { state } = makeSession(["supplier_cancellation"]);
    const box = toolbox(state);
    const before = structuredClone(state);
    expect(await box.use("procurement", "review_spending", { purchaseOrderId: "PO-1", ...approve })).toMatchObject({ code: "FORBIDDEN" });
    expect(await box.use("inventory", "fulfill_order", { orderId: "ORD-1001" })).toMatchObject({ code: "FORBIDDEN" });
    expect(await box.use("verification", "reverse_duplicate", { transactionId: "TX-1" })).toMatchObject({ code: "FORBIDDEN" });
    expect(state).toEqual(before);
  });

  it("gives the Verification agent no tool that changes anything", () => {
    expect(toolsFor("verification").some((t) => t.mutates)).toBe(false);
  });

  it("separates proposing, approving and paying", () => {
    const roles = (name: string) => TOOLS.find((t) => t.name === name)!.roles;
    expect(roles("propose_purchase")).toEqual(["procurement"]);
    expect(roles("review_spending")).toEqual(["finance"]);
  });
});

describe("untrusted input", () => {
  it.each([
    ["unknown tool", "drop_database", {}],
    ["extra field", "reserve_inventory", { orderId: "ORD-1001", force: true }],
    ["wrong type", "reserve_inventory", { orderId: 1001 }],
    ["injection in an id", "reserve_inventory", { orderId: "ORD-1; DROP TABLE" }],
    ["prototype key", "__proto__", {}],
    ["no arguments", "reserve_inventory", null],
  ])("rejects %s without changing state", async (_, tool, args) => {
    const state = createInitialState();
    const before = structuredClone(state);
    expect((await toolbox(state).use("inventory", tool, args)).ok).toBe(false);
    expect(state).toEqual(before);
  });

  it.each([0, -5, 1.5, 1000, "3"])("rejects the purchase quantity %s", async (quantity) => {
    const { state } = makeSession(["supplier_cancellation"]);
    const result = await toolbox(state).use("procurement", "propose_purchase", { supplierId: "harbor", productId: "lamp", quantity });
    expect(result).toMatchObject({ ok: false, code: "INVALID_ARGUMENTS" });
  });
});

describe("purchasing", () => {
  const buy = { supplierId: "harbor", productId: "backpack", quantity: 5 };

  it("charges once, however often the purchase is executed", async () => {
    const { state } = makeSession(["supplier_cancellation"]);
    const box = toolbox(state);
    const cash = state.cashCents;
    const proposal = await box.use("procurement", "propose_purchase", buy);
    const id = { purchaseOrderId: (proposal as { data: { purchaseOrderId: string } }).data.purchaseOrderId };
    expect(await box.use("procurement", "execute_purchase", id)).toMatchObject({ code: "NOT_AUTHORIZED" });
    await box.use("finance", "review_spending", { ...id, ...approve });
    expect(await box.use("procurement", "execute_purchase", id)).toMatchObject({ ok: true });
    expect(await box.use("procurement", "execute_purchase", id)).toMatchObject({ ok: true, replayed: true });
    expect(state.cashCents).toBe(cash - 21_500);
    expect(state.budget.spentCents).toBe(21_500);
  });

  it("refuses approvals that together exceed the budget", async () => {
    const { state } = makeSession(["supplier_cancellation"]);
    const box = toolbox(state);
    await box.use("procurement", "propose_purchase", buy);
    await box.use("procurement", "propose_purchase", { supplierId: "harbor", productId: "lamp", quantity: 8 });
    const [first, second] = state.purchaseOrders.filter((po) => po.status === "proposed");
    expect((await box.use("finance", "review_spending", { purchaseOrderId: first.id, ...approve })).ok).toBe(true);
    expect(await box.use("finance", "review_spending", { purchaseOrderId: second.id, ...approve })).toMatchObject({ code: "OVER_BUDGET" });
  });

  it("refuses purchases nobody needs and suppliers that closed", async () => {
    const { state } = makeSession(["supplier_cancellation"]);
    const box = toolbox(state);
    expect(await box.use("procurement", "propose_purchase", { supplierId: "paperco", productId: "notebook", quantity: 5 })).toMatchObject({ code: "NOT_NEEDED" });
    expect(await box.use("procurement", "propose_purchase", { supplierId: "northwind", productId: "lamp", quantity: 5 })).toMatchObject({ code: "SUPPLIER_CLOSED" });
  });
});

describe("supplier outages", () => {
  const place = async (supplierId: string) => {
    const { state } = makeSession(["api_timeout"]);
    const box = toolbox(state);
    await box.use("procurement", "propose_purchase", { supplierId, productId: "lamp", quantity: 4 });
    const purchaseOrderId = state.purchaseOrders.at(-1)!.id;
    await box.use("finance", "review_spending", { purchaseOrderId, ...approve });
    const cash = state.cashCents;
    const result = await box.use("procurement", "execute_purchase", { purchaseOrderId });
    return { box, state, cash, result };
  };

  it("retries a brief outage and succeeds without paying twice", async () => {
    const { box, state, cash, result } = await place("harbor");
    expect(result.ok).toBe(true);
    expect(box.stats.successfulRetries).toBe(1);
    expect(state.cashCents).toBe(cash - 12_400);
  });

  it("gives up on a lasting outage after the retry limit and charges nothing", async () => {
    const { box, state, cash, result } = await place("northwind");
    expect(result).toMatchObject({ ok: false, code: "TIMEOUT" });
    expect(box.events.filter((e) => e.type === "tool_error")).toHaveLength(3);
    expect(state.cashCents).toBe(cash);
  });
});

describe("orders and time", () => {
  it("ships only reserved stock and collects payment once", async () => {
    const state = createInitialState();
    const box = toolbox(state);
    const order = { orderId: "ORD-1003" };
    expect(await box.use("operations", "fulfill_order", order)).toMatchObject({ code: "NOT_RESERVED" });
    await box.use("inventory", "reserve_inventory", order);
    await box.use("operations", "fulfill_order", order);
    expect(await box.use("operations", "fulfill_order", order)).toMatchObject({ replayed: true });
    expect(state.revenueCents).toBe(17_600);
  });

  it("will not hold the same units for two orders", async () => {
    const state = createInitialState();
    const box = toolbox(state);
    expect((await box.use("inventory", "reserve_inventory", { orderId: "ORD-1005" })).ok).toBe(true);
    expect(await box.use("inventory", "reserve_inventory", { orderId: "ORD-1002" })).toMatchObject({ code: "INSUFFICIENT_STOCK" });
  });

  it("refuses to wait past the deadline of an order that could ship now", async () => {
    const state = createInitialState();
    state.purchaseOrders[0].arrivesAtHour = 60;
    const result = await toolbox(state).use("operations", "receive_delivery", { purchaseOrderId: "PO-1" });
    expect(result).toMatchObject({ ok: false, code: "SHIP_FIRST" });
    expect(state.clockHour).toBe(0);
  });
});

describe("ledger", () => {
  it("reverses a duplicate once and leaves real payments alone", async () => {
    const { state } = makeSession(["duplicate_transaction"]);
    const box = toolbox(state);
    const cash = state.cashCents;
    const transactionId = state.transactions.at(-1)!.id;
    expect(await box.use("finance", "reverse_duplicate", { transactionId: "TX-3" })).toMatchObject({ code: "NOT_DUPLICATE" });
    await box.use("finance", "reverse_duplicate", { transactionId });
    expect(await box.use("finance", "reverse_duplicate", { transactionId })).toMatchObject({ replayed: true });
    expect(state.cashCents).toBe(cash + 20_000);
  });
});
