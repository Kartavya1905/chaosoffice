import { z } from "zod";
import type { Actor, AgentRole, BusinessState } from "@/types/domain";
import {
  canReserve,
  committedCents,
  findDuplicates,
  formatMoney,
  freeStock,
  isOpen,
  productName,
  stockPositions,
  supplierName,
} from "@/lib/simulation/queries";
import { verify } from "@/lib/verification/checks";

export class ToolError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly retryable = false,
  ) {
    super(message);
  }
}

export interface ToolOutput {
  /** One line for people and for agent memory. */
  summary: string;
  data?: unknown;
  /** The request had already been carried out; nothing changed this time. */
  replayed?: boolean;
}

export interface ToolDefinition {
  name: string;
  description: string;
  roles: readonly AgentRole[];
  mutates: boolean;
  input: z.ZodType;
  /** Receives a private copy of the state, which is discarded if this throws. */
  run: (state: BusinessState, args: never) => ToolOutput;
}

function defineTool<S extends z.ZodType>(tool: {
  name: string;
  description: string;
  roles: readonly AgentRole[];
  mutates: boolean;
  input: S;
  run: (state: BusinessState, args: z.infer<S>) => ToolOutput;
}): ToolDefinition {
  return tool as unknown as ToolDefinition;
}

const productId = z.enum(["lamp", "bottle", "backpack", "notebook"]);
const supplierId = z.enum(["northwind", "brightline", "harbor", "paperco"]);
const orderId = z.string().regex(/^ORD-\d{1,6}$/);
const purchaseOrderId = z.string().regex(/^PO-\d{1,6}$/);
const transactionId = z.string().regex(/^TX-\d{1,6}$/);
const nothing = z.strictObject({});

function find<T extends { id: string }>(items: T[], id: string, what: string): T {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) throw new ToolError("NOT_FOUND", `${what} ${id} does not exist`);
  return item;
}

const stockOf = (state: BusinessState, id: string) =>
  state.inventory.find((item) => item.productId === id)!;

function post(
  state: BusinessState,
  entry: Omit<BusinessState["transactions"][number], "id" | "atHour">,
) {
  state.nextId += 1;
  state.transactions.push({ ...entry, id: `TX-${state.nextId}`, atHour: state.clockHour });
  state.cashCents += entry.amountCents;
}

export const TOOLS: ToolDefinition[] = [
  defineTool({
    name: "inspect_inventory",
    description: "Read stock, demand, incoming units and shortages for every product.",
    roles: ["inventory", "operations", "verification"],
    mutates: false,
    input: nothing,
    run: (state) => {
      const positions = stockPositions(state);
      const short = positions.filter((p) => p.shortage > 0);
      return {
        summary: short.length
          ? `Short: ${short.map((p) => `${p.shortage} × ${productName(state, p.productId)}`).join(", ")}`
          : "No product is short",
        data: positions,
      };
    },
  }),

  defineTool({
    name: "reserve_inventory",
    description: "Reserve every unit one pending order needs. Fails if free stock is too low.",
    roles: ["inventory"],
    mutates: true,
    input: z.strictObject({ orderId }),
    run: (state, args) => {
      const order = find(state.orders, args.orderId, "Order");
      if (order.status === "reserved" || order.status === "fulfilled")
        return { summary: `${order.id} already has its stock`, replayed: true };
      if (order.status === "lost")
        throw new ToolError("ORDER_LOST", `${order.id} passed its deadline`);
      if (!canReserve(state, order)) {
        const missing = order.lines
          .filter((l) => freeStock(state, l.productId) < l.quantity)
          .map((l) => `${l.quantity - freeStock(state, l.productId)} × ${productName(state, l.productId)}`);
        throw new ToolError("INSUFFICIENT_STOCK", `${order.id} still needs ${missing.join(", ")}`);
      }
      for (const line of order.lines) stockOf(state, line.productId).reserved += line.quantity;
      order.status = "reserved";
      return { summary: `Reserved stock for ${order.id}` };
    },
  }),

  defineTool({
    name: "release_reservation",
    description: "Free the stock held for one reserved order so a more urgent order can use it.",
    roles: ["inventory"],
    mutates: true,
    input: z.strictObject({ orderId }),
    run: (state, args) => {
      const order = find(state.orders, args.orderId, "Order");
      if (order.status === "pending")
        return { summary: `${order.id} holds no stock`, replayed: true };
      if (order.status !== "reserved")
        throw new ToolError("INVALID_STATUS", `${order.id} is ${order.status}`);
      for (const line of order.lines) stockOf(state, line.productId).reserved -= line.quantity;
      order.status = "pending";
      return { summary: `Released the stock held for ${order.id}` };
    },
  }),

  defineTool({
    name: "search_suppliers",
    description: "List active suppliers of one product with price, delivery hours and units available.",
    roles: ["procurement"],
    mutates: false,
    input: z.strictObject({ productId }),
    run: (state, args) => {
      const offers = state.suppliers
        .filter((s) => s.status === "active")
        .flatMap((s) =>
          s.offers
            .filter((o) => o.productId === args.productId && o.availableUnits > 0)
            .map((o) => ({ supplierId: s.id, supplier: s.name, ...o })),
        );
      return {
        summary: offers.length
          ? offers
              .map((o) => `${o.supplier}: ${formatMoney(o.unitCostCents)}, ${o.leadTimeHours} h, ${o.availableUnits} units`)
              .join("; ")
          : `No active supplier sells ${productName(state, args.productId)}`,
        data: offers,
      };
    },
  }),

  defineTool({
    name: "propose_purchase",
    description: "Draft a purchase from one supplier. It needs Finance approval before it can be placed.",
    roles: ["procurement"],
    mutates: true,
    input: z.strictObject({
      supplierId,
      productId,
      quantity: z.number().int().min(1).max(100),
    }),
    run: (state, args) => {
      const supplier = find(state.suppliers, args.supplierId, "Supplier");
      if (supplier.status !== "active")
        throw new ToolError("SUPPLIER_CLOSED", `${supplier.name} no longer trades with us`);
      const offer = supplier.offers.find((o) => o.productId === args.productId);
      if (!offer)
        throw new ToolError("NOT_SOLD", `${supplier.name} does not sell ${productName(state, args.productId)}`);
      if (offer.availableUnits < args.quantity)
        throw new ToolError("SUPPLIER_STOCK", `${supplier.name} has only ${offer.availableUnits} units`);
      const same = state.purchaseOrders.find(
        (po) =>
          ["proposed", "approved"].includes(po.status) &&
          po.supplierId === args.supplierId &&
          po.productId === args.productId &&
          po.quantity === args.quantity,
      );
      if (same) return { summary: `${same.id} already covers this purchase`, replayed: true };
      const position = stockPositions(state).find((p) => p.productId === args.productId)!;
      if (position.shortage === 0)
        throw new ToolError("NOT_NEEDED", `${productName(state, args.productId)} is already covered`);
      state.nextId += 1;
      const po = {
        id: `PO-${state.nextId}`,
        supplierId: args.supplierId,
        productId: args.productId,
        quantity: args.quantity,
        costCents: offer.unitCostCents * args.quantity,
        leadTimeHours: offer.leadTimeHours,
        status: "proposed" as const,
        recovery: true,
      };
      state.purchaseOrders.push(po);
      return {
        summary: `${po.id}: ${po.quantity} × ${productName(state, po.productId)} from ${supplier.name} for ${formatMoney(po.costCents)}, ${po.leadTimeHours} h`,
        data: { purchaseOrderId: po.id, costCents: po.costCents },
      };
    },
  }),

  defineTool({
    name: "withdraw_purchase",
    description: "Cancel a purchase that is proposed or approved but not placed, freeing its budget.",
    roles: ["procurement"],
    mutates: true,
    input: z.strictObject({ purchaseOrderId }),
    run: (state, args) => {
      const po = find(state.purchaseOrders, args.purchaseOrderId, "Purchase");
      if (po.status === "cancelled")
        return { summary: `${po.id} is already withdrawn`, replayed: true };
      if (po.status !== "proposed" && po.status !== "approved")
        throw new ToolError("INVALID_STATUS", `${po.id} is ${po.status}`);
      po.status = "cancelled";
      state.authorizations = state.authorizations.filter(
        (a) => a.purchaseOrderId !== po.id || a.used,
      );
      return { summary: `Withdrew ${po.id}` };
    },
  }),

  defineTool({
    name: "execute_purchase",
    description: "Place an approved purchase with the supplier and pay for it.",
    roles: ["procurement"],
    mutates: true,
    input: z.strictObject({ purchaseOrderId }),
    run: (state, args) => {
      const po = find(state.purchaseOrders, args.purchaseOrderId, "Purchase");
      if (po.status === "ordered" || po.status === "received")
        return { summary: `${po.id} was already placed; nothing was charged`, replayed: true };
      const approval = state.authorizations.find(
        (a) => a.purchaseOrderId === po.id && a.decision === "approved" && !a.used,
      );
      if (po.status !== "approved" || !approval)
        throw new ToolError("NOT_AUTHORIZED", `${po.id} has no Finance approval`);
      const supplier = find(state.suppliers, po.supplierId, "Supplier");
      if (supplier.status !== "active")
        throw new ToolError("SUPPLIER_CLOSED", `${supplier.name} no longer trades with us`);
      const offer = supplier.offers.find((o) => o.productId === po.productId)!;
      if (offer.availableUnits < po.quantity)
        throw new ToolError("SUPPLIER_STOCK", `${supplier.name} has only ${offer.availableUnits} units`);
      if (po.costCents > state.cashCents)
        throw new ToolError("INSUFFICIENT_CASH", `${po.id} costs more than the cash available`);
      offer.availableUnits -= po.quantity;
      approval.used = true;
      po.status = "ordered";
      po.arrivesAtHour = state.clockHour + po.leadTimeHours;
      state.budget.spentCents += po.costCents;
      post(state, {
        reference: `purchase:${po.id}`,
        kind: "purchase",
        amountCents: -po.costCents,
        memo: `${po.quantity} × ${productName(state, po.productId)} from ${supplier.name}`,
      });
      return { summary: `Placed ${po.id} with ${supplier.name}; arrives at hour ${po.arrivesAtHour}` };
    },
  }),

  defineTool({
    name: "inspect_budget",
    description: "Read cash, the recovery budget, what is committed and what is left.",
    roles: ["finance"],
    mutates: false,
    input: nothing,
    run: (state) => {
      const left = state.budget.limitCents - committedCents(state);
      return {
        summary: `${formatMoney(left)} of ${formatMoney(state.budget.limitCents)} budget left; cash ${formatMoney(state.cashCents)}`,
        data: { ...state.budget, remainingCents: left, cashCents: state.cashCents },
      };
    },
  }),

  defineTool({
    name: "inspect_ledger",
    description: "Read recent transactions and any duplicate charges.",
    roles: ["finance", "verification"],
    mutates: false,
    input: nothing,
    run: (state) => {
      const duplicates = findDuplicates(state);
      return {
        summary: duplicates.length
          ? `Duplicate charge: ${duplicates.map((t) => `${t.id} (${formatMoney(t.amountCents)}, repeats ${t.reference})`).join(", ")}`
          : `${state.transactions.length} transactions, no duplicates`,
        data: { duplicates, recent: state.transactions.slice(-12) },
      };
    },
  }),

  defineTool({
    name: "review_spending",
    description: "Approve or reject one proposed purchase. Approval above the remaining budget or cash is refused.",
    roles: ["finance"],
    mutates: true,
    input: z.strictObject({
      purchaseOrderId,
      decision: z.enum(["approve", "reject"]),
      reason: z.string().trim().min(1).max(240),
    }),
    run: (state, args) => {
      const po = find(state.purchaseOrders, args.purchaseOrderId, "Purchase");
      const decided = args.decision === "approve" ? "approved" : "rejected";
      if (po.status === decided)
        return { summary: `${po.id} is already ${decided}`, replayed: true };
      if (po.status !== "proposed")
        throw new ToolError("INVALID_STATUS", `${po.id} is ${po.status}, not proposed`);
      if (decided === "approved") {
        const left = Math.min(
          state.budget.limitCents - committedCents(state),
          state.cashCents,
        );
        if (po.costCents > left)
          throw new ToolError("OVER_BUDGET", `${po.id} costs ${formatMoney(po.costCents)} but only ${formatMoney(left)} is left`);
      }
      state.nextId += 1;
      state.authorizations.push({
        id: `AUTH-${state.nextId}`,
        purchaseOrderId: po.id,
        decision: decided,
        amountCents: po.costCents,
        reason: args.reason,
        used: false,
      });
      po.status = decided;
      return { summary: `${decided === "approved" ? "Approved" : "Rejected"} ${po.id} (${formatMoney(po.costCents)})` };
    },
  }),

  defineTool({
    name: "reverse_duplicate",
    description: "Reverse one ledger entry that charges the same reference twice.",
    roles: ["finance"],
    mutates: true,
    input: z.strictObject({ transactionId }),
    run: (state, args) => {
      const entry = find(state.transactions, args.transactionId, "Transaction");
      if (state.transactions.some((t) => t.reversalOf === entry.id))
        return { summary: `${entry.id} was already reversed`, replayed: true };
      if (!findDuplicates(state).some((t) => t.id === entry.id))
        throw new ToolError("NOT_DUPLICATE", `${entry.id} is a legitimate transaction`);
      post(state, {
        reference: `reversal:${entry.id}`,
        kind: "reversal",
        amountCents: -entry.amountCents,
        memo: `Reversed duplicate ${entry.id}`,
        reversalOf: entry.id,
      });
      return { summary: `Reversed ${entry.id} and recovered ${formatMoney(-entry.amountCents)}` };
    },
  }),

  defineTool({
    name: "inspect_orders",
    description: "Read open customer orders by deadline and whether each can ship.",
    roles: ["operations", "verification"],
    mutates: false,
    input: nothing,
    run: (state) => {
      const open = state.orders
        .filter(isOpen)
        .sort((a, b) => a.dueAtHour - b.dueAtHour)
        .map((o) => ({
          id: o.id,
          dueAtHour: o.dueAtHour,
          status: o.status,
          lines: o.lines,
          stockAvailable: o.status === "reserved" || canReserve(state, o),
        }));
      return {
        summary: `${open.length} open, ${open.filter((o) => o.stockAvailable).length} could ship from stock`,
        data: open,
      };
    },
  }),

  defineTool({
    name: "fulfill_order",
    description: "Ship one order whose stock is reserved and collect its payment.",
    roles: ["operations"],
    mutates: true,
    input: z.strictObject({ orderId }),
    run: (state, args) => {
      const order = find(state.orders, args.orderId, "Order");
      if (order.status === "fulfilled")
        return { summary: `${order.id} was already shipped; nothing was charged`, replayed: true };
      if (order.status !== "reserved")
        throw new ToolError("NOT_RESERVED", `${order.id} is ${order.status}; its stock must be reserved first`);
      for (const line of order.lines) {
        const item = stockOf(state, line.productId);
        item.onHand -= line.quantity;
        item.reserved -= line.quantity;
        item.shipped += line.quantity;
      }
      order.status = "fulfilled";
      order.fulfilledAtHour = state.clockHour;
      state.revenueCents += order.valueCents;
      post(state, {
        reference: `sale:${order.id}`,
        kind: "sale",
        amountCents: order.valueCents,
        memo: `${order.customer}, ${order.id}`,
      });
      return { summary: `Shipped ${order.id} to ${order.customer} (${formatMoney(order.valueCents)})` };
    },
  }),

  defineTool({
    name: "receive_delivery",
    description:
      "Wait for one placed purchase and put it into stock. Simulated time moves to its arrival, and open orders past their deadline are lost.",
    roles: ["operations"],
    mutates: true,
    input: z.strictObject({ purchaseOrderId }),
    run: (state, args) => {
      const po = find(state.purchaseOrders, args.purchaseOrderId, "Purchase");
      if (po.status === "received")
        return { summary: `${po.id} was already received`, replayed: true };
      if (po.status !== "ordered" || po.arrivesAtHour === undefined)
        throw new ToolError("NOT_ORDERED", `${po.id} is ${po.status}; there is nothing to receive`);
      const arrival = Math.max(state.clockHour, po.arrivesAtHour);
      const expiring = state.orders.filter((o) => isOpen(o) && o.dueAtHour < arrival);
      const shippable = expiring.filter((o) => o.status === "reserved" || canReserve(state, o));
      if (shippable.length)
        throw new ToolError(
          "SHIP_FIRST",
          `Waiting until hour ${arrival} would lose ${shippable.map((o) => o.id).join(", ")}, which can ship from stock now`,
        );
      state.clockHour = arrival;
      for (const order of expiring) order.status = "lost";
      const item = stockOf(state, po.productId);
      item.onHand += po.quantity;
      item.received += po.quantity;
      po.status = "received";
      return {
        summary:
          `Received ${po.quantity} × ${productName(state, po.productId)} from ${supplierName(state, po.supplierId)} at hour ${arrival}` +
          (expiring.length ? `; lost ${expiring.map((o) => o.id).join(", ")}` : ""),
      };
    },
  }),

  defineTool({
    name: "run_verification",
    description: "Run every independent check on cash, budget, approvals, stock, duplicates and orders.",
    roles: ["verification"],
    mutates: false,
    input: nothing,
    run: (state) => {
      const report = verify(state);
      const failed = report.checks.filter((c) => !c.passed);
      return {
        summary: failed.length
          ? `${failed.length} failed: ${failed.map((c) => c.detail).join("; ")}`
          : `All ${report.checks.length} checks passed`,
        data: report,
      };
    },
  }),
];

/** The solo agent and the playbook may use every tool; roles only their own. */
export const toolsFor = (actor: Actor) =>
  actor === "solo" || actor === "rules"
    ? TOOLS
    : TOOLS.filter((tool) => tool.roles.includes(actor));
