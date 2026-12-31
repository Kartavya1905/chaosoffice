import type {
  BusinessState,
  DisruptionKind,
  Incident,
  ProductId,
  SupplierId,
} from "@/types/domain";
import { formatMoney, productName, supplierName } from "./queries";
import { makeOrder } from "./seed";

/** Effects apply directly because they model the outside world, not an agent. */

function cancelDeliveries(
  state: BusinessState,
  supplierId: SupplierId,
  productId?: ProductId,
): string[] {
  return state.purchaseOrders
    .filter(
      (po) =>
        po.supplierId === supplierId &&
        po.status === "ordered" &&
        (!productId || po.productId === productId),
    )
    .map((po) => {
      po.status = "cancelled";
      state.nextId += 1;
      state.transactions.push({
        id: `TX-${state.nextId}`,
        reference: `refund:${po.id}`,
        kind: "refund",
        amountCents: po.costCents,
        atHour: state.clockHour,
        memo: `Refund for cancelled ${po.id}`,
      });
      state.cashCents += po.costCents;
      return `${po.id} (${po.quantity} × ${productName(state, po.productId)}) was cancelled and ${formatMoney(po.costCents)} refunded`;
    });
}

function damageStock(state: BusinessState, productId: ProductId, units: number): string {
  const item = state.inventory.find((i) => i.productId === productId)!;
  const lost = Math.min(units, item.onHand - item.reserved);
  item.onHand -= lost;
  item.damaged += lost;
  return `${lost} × ${productName(state, productId)} destroyed; ${item.onHand} left`;
}

interface Disruption {
  label: string;
  blurb: string;
  apply: (state: BusinessState) => string[];
}

export const DISRUPTION_CATALOG: Record<DisruptionKind, Disruption> = {
  supplier_cancellation: {
    label: "Supplier cancels",
    blurb: "Northwind stops trading and drops both deliveries on the way.",
    apply: (state) => {
      state.suppliers.find((s) => s.id === "northwind")!.status = "closed";
      return ["Northwind Supply stopped trading with the shop", ...cancelDeliveries(state, "northwind")];
    },
  },
  demand_surge: {
    label: "Demand surge",
    blurb: "Three rush orders arrive for 12 backpacks.",
    apply: (state) => {
      const surge: [string, number, number][] = [
        ["Alpine Tours", 5, 30],
        ["Harvest Festival", 4, 40],
        ["Lakeside Scouts", 3, 60],
      ];
      let next = Math.max(...state.orders.map((o) => Number(o.id.slice(4))));
      return surge.map(([customer, quantity, due]) => {
        next += 1;
        const order = makeOrder(`ORD-${next}`, customer, state.clockHour + due, [
          { productId: "backpack", quantity },
        ]);
        state.orders.push(order);
        return `${customer} ordered ${quantity} × Backpack, due at hour ${order.dueAtHour}`;
      });
    },
  },
  inventory_shortage: {
    label: "Stock destroyed",
    blurb: "A burst pipe ruins every lamp and most of the bottles.",
    apply: (state) => [damageStock(state, "lamp", 6), damageStock(state, "bottle", 20)],
  },
  budget_cut: {
    label: "Budget cut",
    blurb: "The recovery budget drops by two thirds as a delivery falls through.",
    apply: (state) => {
      const before = state.budget.limitCents;
      state.budget.limitCents = Math.max(state.budget.spentCents, Math.round(before / 3));
      return [
        `Recovery budget cut from ${formatMoney(before)} to ${formatMoney(state.budget.limitCents)}`,
        ...cancelDeliveries(state, "northwind", "backpack"),
      ];
    },
  },
  api_timeout: {
    label: "Supplier systems fail",
    blurb: "Northwind's ordering goes down, Harbor's is flaky, and lamps are lost.",
    apply: (state) => {
      state.faults.push(
        { supplierId: "northwind", remainingFailures: null },
        { supplierId: "harbor", remainingFailures: 1 },
      );
      return [
        `${supplierName(state, "northwind")} ordering service is not responding`,
        `${supplierName(state, "harbor")} ordering service is unstable`,
        damageStock(state, "lamp", 6),
      ];
    },
  },
  duplicate_transaction: {
    label: "Double charge",
    blurb: "A supplier payment is taken from the account twice.",
    apply: (state) => {
      const original = state.transactions.find(
        (t) => t.kind === "purchase" && t.amountCents <= state.cashCents,
      );
      if (!original) return ["No payment was available to duplicate"];
      state.nextId += 1;
      state.transactions.push({ ...original, id: `TX-${state.nextId}`, atHour: state.clockHour });
      state.cashCents += original.amountCents;
      return [`${formatMoney(-original.amountCents)} for ${original.reference.slice(9)} left the account a second time`];
    },
  },
};

/** Opens an incident by applying one or more disruptions. */
export function disrupt(
  state: BusinessState,
  kinds: DisruptionKind[],
  description?: string,
): Incident {
  const unique = [...new Set(kinds)];
  const effects = unique.flatMap((kind) => DISRUPTION_CATALOG[kind].apply(state));
  return {
    id: crypto.randomUUID(),
    kinds: unique,
    title: unique.map((kind) => DISRUPTION_CATALOG[kind].label).join(" + "),
    description: description ?? unique.map((kind) => DISRUPTION_CATALOG[kind].blurb).join(" "),
    effects,
    status: "open",
  };
}
