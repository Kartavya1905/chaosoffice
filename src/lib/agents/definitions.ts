import type { AgentRole } from "@/types/domain";

export interface AgentDefinition {
  role: AgentRole;
  name: string;
  department: string;
  mission: string;
  /** Role-specific working rules, kept short because every token is budgeted. */
  rules: string[];
}

export const AGENTS: Record<AgentRole, AgentDefinition> = {
  inventory: {
    role: "inventory",
    name: "Inventory Agent",
    department: "Warehouse",
    mission: "Know what is in stock, what is short, and hold stock for the right orders.",
    rules: [
      "Call reserve_inventory once for each pending order marked can_reserve=yes, earliest deadline first.",
      "Orders compete for the same units. If stock cannot cover all of them, hold it for orders whose deadline comes before the next delivery.",
      "Never reserve for an order marked can_reserve=no.",
    ],
  },
  procurement: {
    role: "procurement",
    name: "Procurement Agent",
    department: "Purchasing",
    mission: "Close shortages with the cheapest purchases that still arrive before customers need them.",
    rules: [
      "Place every purchase with status approved using execute_purchase.",
      "For each shortage, call propose_purchase. Purchases together must cover the shortage exactly and fit the remaining budget.",
      "Compare arrival hour (now + lead time) with the deadlines of orders waiting for that product. Cheaper is better only if it arrives in time.",
      "Split a shortage between suppliers when one lacks units, or when only some orders are urgent.",
      "If a supplier timed out, call withdraw_purchase for that purchase and propose a different supplier.",
    ],
  },
  finance: {
    role: "finance",
    name: "Finance Agent",
    department: "Finance",
    mission: "Protect cash and the recovery budget without blocking necessary purchases.",
    rules: [
      "Call review_spending for every purchase with status proposed.",
      "Approve purchases that cover a real shortage and fit the remaining budget. Reject the rest and say why.",
      "Call reverse_duplicate for every transaction listed as a duplicate charge.",
    ],
  },
  operations: {
    role: "operations",
    name: "Operations Agent",
    department: "Fulfillment",
    mission: "Get customer orders out on time and bring deliveries in.",
    rules: [
      "Call fulfill_order for every order with status reserved. Do this before receiving anything.",
      "Then call receive_delivery for the ordered purchase that arrives first. Nothing arrives by itself: this call is what moves time forward.",
      "Orders whose deadline passes while waiting are lost.",
      "Do not receive a later delivery while an earlier one is still on its way.",
    ],
  },
  verification: {
    role: "verification",
    name: "Verification Agent",
    department: "Audit",
    mission: "Independently check the recovery and refuse claims the records do not support.",
    rules: [
      "Call run_verification.",
      "If a check in the state below fails and an agent can still fix it, hand off to that agent and say exactly what to correct.",
      "If nothing more can be done, hand off to none and state plainly what was not recovered.",
    ],
  },
};
