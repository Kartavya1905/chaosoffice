import type { AgentRole } from "@/types/domain";

/** Plain names for tools, and the department whose job each one is. */
export const TOOL_LABELS: Record<string, { label: string; room: AgentRole }> = {
  inspect_inventory: { label: "Check stock", room: "inventory" },
  reserve_inventory: { label: "Reserve stock", room: "inventory" },
  release_reservation: { label: "Release stock", room: "inventory" },
  search_suppliers: { label: "Compare suppliers", room: "procurement" },
  propose_purchase: { label: "Propose purchase", room: "procurement" },
  withdraw_purchase: { label: "Withdraw purchase", room: "procurement" },
  execute_purchase: { label: "Place purchase", room: "procurement" },
  inspect_budget: { label: "Check budget", room: "finance" },
  inspect_ledger: { label: "Check ledger", room: "finance" },
  review_spending: { label: "Review spending", room: "finance" },
  reverse_duplicate: { label: "Reverse double charge", room: "finance" },
  inspect_orders: { label: "Check orders", room: "operations" },
  fulfill_order: { label: "Ship order", room: "operations" },
  receive_delivery: { label: "Receive delivery", room: "operations" },
  run_verification: { label: "Run checks", room: "verification" },
};

export const toolLabel = (tool: string) => TOOL_LABELS[tool]?.label ?? tool;
