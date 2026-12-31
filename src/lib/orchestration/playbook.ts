import { canReserve, findDuplicates, stockPositions } from "@/lib/simulation/queries";
import type { RunContext } from "./context";

/**
 * Deterministic automation with no AI: the usual reorder rules. Ship what is
 * ready by deadline, buy shortages from the cheapest supplier, move to the next
 * one on failure. It does not weigh delivery time against deadlines.
 *
 * It is a benchmark strategy and the labelled fallback when no model answers.
 */
export async function runPlaybook(run: RunContext) {
  const { state } = run;
  const actor = "rules" as const;
  const decide = (summary: string, evidence: string[] = []) =>
    run.emit({ type: "decision", actor, source: "rules", summary, evidence });

  run.emit({ type: "agent_activated", actor, reason: "Fixed rules, no AI" });

  const duplicates = findDuplicates(state);
  if (duplicates.length) {
    decide("Reverse every repeated charge", duplicates.map((t) => t.id));
    for (const entry of duplicates)
      await run.useTool(actor, "reverse_duplicate", { transactionId: entry.id });
  }

  const shipReady = async () => {
    const byDeadline = [...state.orders].sort((a, b) => a.dueAtHour - b.dueAtHour);
    for (const { id } of byDeadline) {
      const order = state.orders.find((o) => o.id === id)!;
      if (order.status === "pending" && canReserve(state, order))
        await run.useTool(actor, "reserve_inventory", { orderId: id });
      if (state.orders.find((o) => o.id === id)!.status === "reserved")
        await run.useTool(actor, "fulfill_order", { orderId: id });
    }
  };

  // Approvals left over from an interrupted AI run are completed, not repeated.
  for (const po of state.purchaseOrders.filter((p) => p.recovery && p.status === "proposed"))
    await run.useTool(actor, "withdraw_purchase", { purchaseOrderId: po.id });
  for (const po of state.purchaseOrders.filter((p) => p.recovery && p.status === "approved")) {
    const placed = await run.useTool(actor, "execute_purchase", { purchaseOrderId: po.id });
    if (!placed.ok) await run.useTool(actor, "withdraw_purchase", { purchaseOrderId: po.id });
  }

  decide("Ship every order that stock already covers, earliest deadline first");
  await shipReady();

  for (const { productId } of stockPositions(state).filter((p) => p.shortage > 0)) {
    const offers = state.suppliers
      .filter((s) => s.status === "active")
      .flatMap((s) => s.offers.filter((o) => o.productId === productId).map((o) => ({ ...o, supplierId: s.id })))
      .sort((a, b) => a.unitCostCents - b.unitCostCents);
    decide(`Buy the ${productId} shortage from the cheapest supplier`, offers.map((o) => o.supplierId));

    for (const offer of offers) {
      const { shortage } = stockPositions(state).find((p) => p.productId === productId)!;
      const quantity = Math.min(shortage, offer.availableUnits);
      if (quantity <= 0) continue;
      const proposal = await run.useTool(actor, "propose_purchase", {
        supplierId: offer.supplierId,
        productId,
        quantity,
      });
      if (!proposal.ok) continue;
      const { purchaseOrderId } = proposal.data as { purchaseOrderId: string };
      const approval = await run.useTool(actor, "review_spending", {
        purchaseOrderId,
        decision: "approve",
        reason: "Within the remaining budget",
      });
      const placed =
        approval.ok && (await run.useTool(actor, "execute_purchase", { purchaseOrderId }));
      if (!placed || !placed.ok)
        await run.useTool(actor, "withdraw_purchase", { purchaseOrderId });
    }
  }

  const waiting = () =>
    state.purchaseOrders
      .filter((po) => po.status === "ordered")
      .sort((a, b) => a.arrivesAtHour! - b.arrivesAtHour!);
  if (waiting().length) decide("Receive deliveries in order of arrival and ship after each one");
  while (waiting().length) {
    const received = await run.useTool(actor, "receive_delivery", { purchaseOrderId: waiting()[0].id });
    if (!received.ok) break;
    await shipReady();
  }
}
