/** Shared domain types. Money is always whole cents; time is simulated hours. */

export type ProductId = "lamp" | "bottle" | "backpack" | "notebook";
export type SupplierId = "northwind" | "brightline" | "harbor" | "paperco";

export interface Product {
  id: ProductId;
  name: string;
  priceCents: number;
}

export interface InventoryItem {
  productId: ProductId;
  onHand: number;
  reserved: number;
  /** The four counters below let verification re-derive `onHand`. */
  opening: number;
  received: number;
  shipped: number;
  damaged: number;
}

export interface SupplierOffer {
  productId: ProductId;
  unitCostCents: number;
  leadTimeHours: number;
  availableUnits: number;
}

export interface Supplier {
  id: SupplierId;
  name: string;
  status: "active" | "closed";
  offers: SupplierOffer[];
}

export interface OrderLine {
  productId: ProductId;
  quantity: number;
}

export type OrderStatus = "pending" | "reserved" | "fulfilled" | "lost";

export interface CustomerOrder {
  id: string;
  customer: string;
  lines: OrderLine[];
  valueCents: number;
  dueAtHour: number;
  status: OrderStatus;
  fulfilledAtHour?: number;
}

export type PurchaseOrderStatus =
  | "proposed"
  | "approved"
  | "rejected"
  | "ordered"
  | "received"
  | "cancelled";

export interface PurchaseOrder {
  id: string;
  supplierId: SupplierId;
  productId: ProductId;
  quantity: number;
  costCents: number;
  leadTimeHours: number;
  status: PurchaseOrderStatus;
  arrivesAtHour?: number;
  /** False for deliveries that were already on the way before the incident. */
  recovery: boolean;
}

export interface SpendingAuthorization {
  id: string;
  purchaseOrderId: string;
  decision: "approved" | "rejected";
  amountCents: number;
  reason: string;
  used: boolean;
}

export interface Transaction {
  id: string;
  /** The business event being paid for. Two live entries with one reference are a duplicate. */
  reference: string;
  kind: "opening" | "purchase" | "sale" | "refund" | "reversal";
  amountCents: number;
  atHour: number;
  memo: string;
  reversalOf?: string;
}

/** A supplier ordering service that times out. `null` means until further notice. */
export interface ServiceFault {
  supplierId: SupplierId;
  remainingFailures: number | null;
}

export interface BusinessState {
  clockHour: number;
  cashCents: number;
  revenueCents: number;
  budget: { limitCents: number; spentCents: number };
  products: Product[];
  inventory: InventoryItem[];
  suppliers: Supplier[];
  orders: CustomerOrder[];
  purchaseOrders: PurchaseOrder[];
  authorizations: SpendingAuthorization[];
  transactions: Transaction[];
  faults: ServiceFault[];
  /** Source of readable ids such as PO-3. */
  nextId: number;
}

export const AGENT_ROLES = [
  "inventory",
  "procurement",
  "finance",
  "operations",
  "verification",
] as const;
export type AgentRole = (typeof AGENT_ROLES)[number];

/** Who is acting. `solo` is the single-agent benchmark, `rules` the playbook. */
export type Actor = AgentRole | "solo" | "rules";

export const DISRUPTIONS = [
  "supplier_cancellation",
  "demand_surge",
  "inventory_shortage",
  "budget_cut",
  "api_timeout",
  "duplicate_transaction",
] as const;
export type DisruptionKind = (typeof DISRUPTIONS)[number];

export interface Incident {
  id: string;
  kinds: DisruptionKind[];
  title: string;
  description: string;
  /** Facts about what changed, written by the simulator. */
  effects: string[];
  status: "open" | "recovered" | "partial" | "unresolved";
}

export type Strategy = "team" | "solo" | "rules";
export type RunOutcome = "recovered" | "partial" | "unresolved";

export interface Check {
  id: string;
  label: string;
  /** Constraints must never break. Goals measure how complete the recovery is. */
  kind: "constraint" | "goal";
  passed: boolean;
  detail: string;
}

export interface VerificationReport {
  outcome: RunOutcome;
  checks: Check[];
  ordersFulfilled: number;
  ordersTotal: number;
}

export interface RunMetrics {
  durationMs: number;
  ordersRecovered: number;
  ordersTotal: number;
  ordersLost: number;
  spentCents: number;
  toolCalls: number;
  failedToolCalls: number;
  successfulRetries: number;
  constraintViolations: number;
  modelCalls: number;
  tokens: number;
  agentTurns: number;
  simulatedHours: number;
}

type EventBody =
  | { type: "run_started"; strategy: Strategy; model: string | null; title: string }
  | { type: "agent_activated"; actor: Actor; reason: string }
  | {
      type: "decision";
      actor: Actor;
      source: "model" | "rules";
      /** Set when several models were available: the one that made this decision. */
      model?: string;
      summary: string;
      evidence: string[];
    }
  | { type: "handoff"; from: Actor; to: Actor; message: string }
  | { type: "tool_call"; callId: string; actor: Actor; tool: string; args: unknown }
  | {
      type: "tool_result";
      callId: string;
      actor: Actor;
      tool: string;
      summary: string;
      attempt: number;
      replayed: boolean;
      durationMs: number;
    }
  | {
      type: "tool_error";
      callId: string;
      actor: Actor;
      tool: string;
      code: string;
      message: string;
      attempt: number;
      willRetry: boolean;
    }
  | { type: "fallback"; actor: Actor; message: string }
  | {
      type: "model_error";
      actor: Actor;
      message: string;
      willRetry: boolean;
      /** The next try, when there is one. */
      attempt?: number;
      maxAttempts?: number;
      retryInMs?: number;
    }
  /** A backup model answered because the ones before it did not. Still real AI. */
  | { type: "model_switch"; actor: Actor; model: string; skipped: { model: string; reason: string }[] }
  | { type: "verification"; report: VerificationReport; final: boolean }
  | { type: "run_finished"; outcome: RunOutcome; reason: string; metrics: RunMetrics };

export type ExecutionEvent = EventBody & {
  seq: number;
  /** Milliseconds since the run started. */
  at: number;
};
export type NewEvent = EventBody;

export interface RunRecord {
  id: string;
  strategy: Strategy;
  model: string | null;
  incident: Incident;
  startedAt: string;
  status: "running" | "finished";
  outcome: RunOutcome | null;
  metrics: RunMetrics | null;
  events: ExecutionEvent[];
  /** True if the rule-based playbook had to take over from the model. */
  usedFallback: boolean;
}

/** One isolated copy of the shop, saved as a single versioned document. */
export interface SimulationSession {
  id: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  state: BusinessState;
  incident: Incident | null;
  runs: RunRecord[];
}
