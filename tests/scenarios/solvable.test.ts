import { expect, it } from "vitest";
import { verify } from "@/lib/verification/checks";
import type { Actor } from "@/types/domain";
import { makeSession, toolbox } from "../helpers";

/** The hardest incident has a perfect answer, so a missed order is a real shortfall. */
it("supplier cancellation can be fully recovered within budget", async () => {
  const { state } = makeSession(["supplier_cancellation"]);
  const tools = toolbox(state);
  const act = async (actor: Actor, tool: string, args: Record<string, unknown>) => {
    const outcome = await tools.use(actor, tool, args);
    expect(outcome.ok, `${tool} ${JSON.stringify(outcome)}`).toBe(true);
  };
  const buy = async (supplierId: string, productId: string, quantity: number) => {
    await act("procurement", "propose_purchase", { supplierId, productId, quantity });
    const purchaseOrderId = state.purchaseOrders.at(-1)!.id;
    await act("finance", "review_spending", { purchaseOrderId, decision: "approve", reason: "Covers a shortage" });
    await act("procurement", "execute_purchase", { purchaseOrderId });
    return purchaseOrderId;
  };
  const ship = async (...orders: string[]) => {
    for (const orderId of orders) {
      await act("inventory", "reserve_inventory", { orderId });
      await act("operations", "fulfill_order", { orderId });
    }
  };

  await ship("ORD-1002", "ORD-1001", "ORD-1003", "ORD-1006");
  const express = await buy("harbor", "backpack", 3);
  const lamps = await buy("brightline", "lamp", 8);
  const backpacks = await buy("brightline", "backpack", 2);
  await act("operations", "receive_delivery", { purchaseOrderId: express });
  await ship("ORD-1005");
  await act("operations", "receive_delivery", { purchaseOrderId: lamps });
  await act("operations", "receive_delivery", { purchaseOrderId: backpacks });
  await ship("ORD-1004", "ORD-1007", "ORD-1008");

  expect(verify(state).outcome).toBe("recovered");
  expect(state.budget.spentCents).toBe(37_900);
});
