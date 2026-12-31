import type { AgentRole, BusinessState } from "@/types/domain";
import { canReserve, findDuplicates, stockPositions } from "@/lib/simulation/queries";

export interface Task {
  role: AgentRole;
  reason: string;
}

/**
 * Work the business needs right now, most urgent first. This is derived from
 * state, so each incident produces its own sequence of agents.
 */
export function pendingWork(state: BusinessState): Task[] {
  const tasks: Task[] = [];
  const add = (count: number, role: AgentRole, reason: (n: number) => string) => {
    if (count > 0) tasks.push({ role, reason: reason(count) });
  };
  const s = (n: number) => (n === 1 ? "" : "s");
  const purchases = (status: string) =>
    state.purchaseOrders.filter((po) => po.status === status).length;

  add(findDuplicates(state).length, "finance", (n) => `${n} duplicate charge${s(n)} in the ledger`);
  add(state.orders.filter((o) => o.status === "reserved").length, "operations", (n) => `${n} order${s(n)} ready to ship`);
  add(state.orders.filter((o) => canReserve(state, o)).length, "inventory", (n) => `${n} order${s(n)} waiting for stock to be reserved`);
  add(purchases("approved"), "procurement", (n) => `${n} approved purchase${s(n)} to place`);
  add(purchases("proposed"), "finance", (n) => `${n} purchase${s(n)} waiting for approval`);
  add(stockPositions(state).filter((p) => p.shortage > 0).length, "procurement", (n) => `${n} product${s(n)} short`);
  // Waiting for a delivery moves time, so it comes after everything above.
  add(purchases("ordered"), "operations", (n) => `${n} deliver${n === 1 ? "y" : "ies"} on the way`);
  return tasks;
}

/**
 * Chooses who acts next. A handoff is honoured if that agent really has work;
 * otherwise the most urgent task wins. Agents that just acted without changing
 * anything are skipped until something changes.
 */
export function chooseNext(
  state: BusinessState,
  handoffTo: AgentRole | null,
  stalled: ReadonlySet<AgentRole>,
): Task | null {
  const tasks = pendingWork(state).filter((task) => !stalled.has(task.role));
  const urgent = tasks[0];
  if (!urgent) return null;
  const requested = tasks.find((task) => task.role === handoffTo);
  // Receiving a delivery can expire orders, so a handoff may not skip to it.
  const jumpsAhead = requested?.reason.includes("on the way") && requested !== urgent;
  return requested && !jumpsAhead ? requested : urgent;
}
