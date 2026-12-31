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
      "Call reserve_inventory once for each pending order marked can_reserve=yes, earliest deadline first. Together those orders fit the free stock.",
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
      "For each shortage, call propose_purchase in this turn. Every supplier offer is already listed, so searching first only loses time.",
      "Each shortage lists how many units are needed by which hour. For each of those lines, choose the cheapest of the suppliers it names as in time. A supplier named as too late loses that order. If none is in time, buy nothing for that line.",
      "Different lines may need different suppliers. Use one purchase per supplier, only as many units as the lines need, and stay within the remaining budget. If the budget cannot cover every line, cover the most orders.",
      "The recovery budget is fixed and nobody can raise it. If no listed offer fits what is left, propose nothing and hand off to verification, saying which order cannot be saved.",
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
      "Approve purchases that cover a real shortage in time and fit the remaining budget. Reject the rest and say why.",
      "A purchase marked TOO LATE loses the orders it names. If a supplier in time exists, reject it and tell procurement which units need a faster supplier. If none exists, judge it by the other orders it still covers.",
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
      "Then look at Next delivery. Call receive_delivery only if it says the shop is ready to wait, and only for the purchase it names. Nothing arrives by itself: this call is what moves time forward.",
      "Time that passes before a purchase is placed makes that purchase arrive later, so shortages come before waiting.",
      "Orders whose deadline passes while waiting are lost.",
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
