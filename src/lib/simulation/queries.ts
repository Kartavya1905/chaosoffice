import type { BusinessState, CustomerOrder, ProductId, Transaction } from "@/types/domain";

/** Read-only calculations shared by tools, prompts, checks and the UI. */

export const formatMoney = (cents: number) =>
  `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;

export const productName = (state: BusinessState, id: ProductId) =>
  state.products.find((p) => p.id === id)?.name ?? id;

export const supplierName = (state: BusinessState, id: string) =>
  state.suppliers.find((s) => s.id === id)?.name ?? id;

export const isOpen = (order: CustomerOrder) =>
  order.status === "pending" || order.status === "reserved";

export function freeStock(state: BusinessState, productId: ProductId): number {
  const item = state.inventory.find((i) => i.productId === productId);
  return item ? item.onHand - item.reserved : 0;
}

export const canReserve = (state: BusinessState, order: CustomerOrder) =>
  order.status === "pending" &&
  order.lines.every((line) => freeStock(state, line.productId) >= line.quantity);

export interface StockPosition {
  productId: ProductId;
  onHand: number;
  reserved: number;
  /** Units open orders still need that are not reserved yet. */
  needed: number;
  /** Units ordered from suppliers and not received yet. */
  incoming: number;
  /** Units proposed or approved but not ordered yet. */
  planned: number;
  /** Units no stock, delivery or plan covers. */
  shortage: number;
}

export function stockPositions(state: BusinessState): StockPosition[] {
  return state.inventory.map((item) => {
    const { productId, onHand, reserved } = item;
    const needed = state.orders
      .filter((order) => order.status === "pending")
      .flatMap((order) => order.lines)
      .filter((line) => line.productId === productId)
      .reduce((sum, line) => sum + line.quantity, 0);
    const purchased = (statuses: string[]) =>
      state.purchaseOrders
        .filter((po) => po.productId === productId && statuses.includes(po.status))
        .reduce((sum, po) => sum + po.quantity, 0);
    const incoming = purchased(["ordered"]);
    const planned = purchased(["proposed", "approved"]);
    return {
      productId,
      onHand,
      reserved,
      needed,
      incoming,
      planned,
      shortage: Math.max(0, needed - (onHand - reserved) - incoming - planned),
    };
  });
}

/** Budget already spent plus approvals that have not been used yet. */
export function committedCents(state: BusinessState): number {
  return (
    state.budget.spentCents +
    state.authorizations
      .filter((a) => a.decision === "approved" && !a.used)
      .reduce((sum, a) => sum + a.amountCents, 0)
  );
}

/** Ledger entries that repeat an earlier reference and were not reversed. */
export function findDuplicates(state: BusinessState): Transaction[] {
  const reversed = new Set(state.transactions.map((t) => t.reversalOf).filter(Boolean));
  const seen = new Set<string>();
  return state.transactions.filter((t) => {
    if (reversed.has(t.id)) return false;
    if (seen.has(t.reference)) return true;
    seen.add(t.reference);
    return false;
  });
}

export type Health = "healthy" | "at_risk" | "disrupted" | "recovering";

/** Health is derived from facts, never stored. */
export function operationalHealth(state: BusinessState): {
  level: Exclude<Health, "recovering">;
  reasons: string[];
} {
  const reasons: string[] = [];
  const lost = state.orders.filter((o) => o.status === "lost").length;
  const short = stockPositions(state).filter((p) => p.shortage > 0);
  const duplicates = findDuplicates(state).length;
  if (lost) reasons.push(`${lost} order${lost > 1 ? "s" : ""} lost`);
  for (const p of short)
    reasons.push(`${p.shortage} × ${productName(state, p.productId)} short`);
  if (duplicates)
    reasons.push(`${duplicates} duplicate charge${duplicates > 1 ? "s" : ""}`);
  if (state.faults.some((f) => f.remainingFailures !== 0))
    reasons.push("A supplier service is failing");
  const unplaced = state.purchaseOrders.filter((po) => po.status === "proposed" || po.status === "approved").length;
  if (unplaced)
    reasons.push(`${unplaced} purchase${unplaced > 1 ? "s" : ""} not placed yet`);
  const severe = lost > 0 || short.length > 0 || duplicates > 0;
  return {
    level: severe ? "disrupted" : reasons.length ? "at_risk" : "healthy",
    reasons,
  };
}

/** The same, for people: a shop with an open incident is not healthy until the result has been checked. */
export function shownHealth(state: BusinessState, incidentOpen: boolean): { level: Health; reasons: string[] } {
  const health = operationalHealth(state);
  return incidentOpen && health.level === "healthy" ? { level: "recovering", reasons: ["Orders still to deliver and check"] } : health;
}

/** Pending orders that current stock covers together, earliest deadline first. */
export function reservableTogether(state: BusinessState): Set<string> {
  const free = new Map(state.inventory.map((i) => [i.productId, freeStock(state, i.productId)]));
  const ids = new Set<string>();
  for (const order of state.orders.filter((o) => o.status === "pending").sort((a, b) => a.dueAtHour - b.dueAtHour)) {
    if (order.lines.some((l) => free.get(l.productId)! < l.quantity)) continue;
    for (const l of order.lines) free.set(l.productId, free.get(l.productId)! - l.quantity);
    ids.add(order.id);
  }
  return ids;
}

export interface Need {
  orderId: string;
  units: number;
  byHour: number;
}

/** Matches stock and purchases under way to pending orders by deadline. Returns what is missing and what is left over. */
function cover(state: BusinessState, id: ProductId) {
  const underWay = state.purchaseOrders
    .filter((po) => po.productId === id && ["proposed", "approved", "ordered"].includes(po.status))
    .map((po) => ({ po: po.id as string | null, units: po.quantity, at: po.arrivesAtHour ?? state.clockHour + po.leadTimeHours }));
  const supply = [{ po: null as string | null, units: freeStock(state, id), at: state.clockHour }, ...underWay].sort((a, b) => a.at - b.at);
  const gaps: Need[] = [];
  for (const order of state.orders.filter((o) => o.status === "pending").sort((a, b) => a.dueAtHour - b.dueAtHour)) {
    let units = order.lines.filter((l) => l.productId === id).reduce((sum, l) => sum + l.quantity, 0);
    for (const batch of supply) {
      if (batch.at > order.dueAtHour) break;
      const used = Math.min(units, batch.units);
      batch.units -= used;
      units -= used;
    }
    if (units > 0) gaps.push({ orderId: order.id, units, byHour: order.dueAtHour });
  }
  return { gaps, spare: supply.filter((batch) => batch.units > 0) };
}

/**
 * Units of one product that neither stock nor purchases under way will cover,
 * and the hour each is needed. It states the gap, not how to close it.
 */
export const neededBy = (state: BusinessState, id: ProductId): Need[] => cover(state, id).gaps;

/** Open orders a purchase was meant for but would miss: its spare units arrive after their deadline. */
export function missedBy(state: BusinessState, purchaseId: string): Need[] {
  const po = state.purchaseOrders.find((p) => p.id === purchaseId);
  if (!po) return [];
  const { gaps, spare } = cover(state, po.productId);
  const late = spare.find((batch) => batch.po === purchaseId);
  return late ? gaps.filter((gap) => late.at > gap.byHour) : [];
}

/** What each active supplier offers for a product, and when it would arrive if ordered now. */
export function offersFor(state: BusinessState, id: ProductId) {
  return state.suppliers
    .filter((s) => s.status === "active")
    .flatMap((s) =>
      s.offers
        .filter((o) => o.productId === id && o.availableUnits > 0)
        .map((o) => ({ supplierId: s.id, unitCostCents: o.unitCostCents, units: o.availableUnits, arrivesAt: state.clockHour + o.leadTimeHours })),
    );
}
