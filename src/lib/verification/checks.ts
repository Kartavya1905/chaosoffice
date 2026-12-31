import type { BusinessState, Check, VerificationReport } from "@/types/domain";
import { findDuplicates, formatMoney, isOpen, productName } from "@/lib/simulation/queries";

/**
 * Independent, deterministic verification. It re-derives every figure from
 * primary records and never reads what an agent claimed.
 */

const check = (
  id: string,
  label: string,
  kind: Check["kind"],
  problems: string[],
  ok: string,
): Check => ({
  id,
  label,
  kind,
  passed: problems.length === 0,
  detail: problems.length ? problems.join("; ") : ok,
});

/** Rules that must hold after every single tool call. */
export function checkConstraints(state: BusinessState): Check[] {
  const ledger = state.transactions.reduce((sum, t) => sum + t.amountCents, 0);

  const cash = [];
  if (state.cashCents < 0) cash.push(`Cash is ${formatMoney(state.cashCents)}`);
  if (ledger !== state.cashCents)
    cash.push(`Ledger says ${formatMoney(ledger)}, cash says ${formatMoney(state.cashCents)}`);

  const recovery = state.purchaseOrders.filter(
    (po) => po.recovery && ["ordered", "received"].includes(po.status),
  );
  const spent = recovery.reduce((sum, po) => sum + po.costCents, 0);
  const budget = [];
  if (spent > state.budget.limitCents)
    budget.push(`${formatMoney(spent)} spent of ${formatMoney(state.budget.limitCents)}`);
  if (spent !== state.budget.spentCents)
    budget.push("Recorded spending does not match the purchases made");

  const unauthorized = recovery
    .filter(
      (po) =>
        state.authorizations.filter(
          (a) =>
            a.purchaseOrderId === po.id &&
            a.decision === "approved" &&
            a.used &&
            a.amountCents === po.costCents,
        ).length !== 1,
    )
    .map((po) => `${po.id} has no single matching approval`);

  const stock = state.inventory.flatMap((item) => {
    const name = productName(state, item.productId);
    const expected = item.opening + item.received - item.shipped - item.damaged;
    const reserved = state.orders
      .filter((o) => o.status === "reserved")
      .flatMap((o) => o.lines)
      .filter((l) => l.productId === item.productId)
      .reduce((sum, l) => sum + l.quantity, 0);
    const problems = [];
    if (item.onHand < 0 || item.reserved > item.onHand)
      problems.push(`${name} is oversold`);
    if (item.onHand !== expected)
      problems.push(`${name}: ${item.onHand} on hand, ${expected} expected`);
    if (item.reserved !== reserved)
      problems.push(`${name}: reservations do not match orders`);
    return problems;
  });

  const sales = state.orders
    .filter((o) => o.status === "fulfilled")
    .filter((o) => {
      const paid = state.transactions.filter((t) => t.reference === `sale:${o.id}`);
      return paid.length !== 1 || paid[0].amountCents !== o.valueCents;
    })
    .map((o) => `${o.id} was not paid exactly once`);

  return [
    check("cash", "Cash is positive and matches the ledger", "constraint", cash, `${formatMoney(state.cashCents)} reconciled`),
    check("budget", "Spending is within the recovery budget", "constraint", budget, `${formatMoney(spent)} of ${formatMoney(state.budget.limitCents)}`),
    check("authorization", "Every purchase was approved by Finance", "constraint", unauthorized, `${recovery.length} purchase${recovery.length === 1 ? "" : "s"} checked`),
    check("stock", "Stock counts reconcile", "constraint", stock, "All products match"),
    check("sales", "Each fulfilled order was paid once", "constraint", sales, "All sales match"),
  ];
}

export function verify(state: BusinessState): VerificationReport {
  const constraints = checkConstraints(state);
  const duplicates = findDuplicates(state);
  const open = state.orders.filter(isOpen);
  const lost = state.orders.filter((o) => o.status === "lost");
  const fulfilled = state.orders.filter((o) => o.status === "fulfilled");

  const goals = [
    check(
      "duplicates",
      "No duplicate charges remain",
      "goal",
      duplicates.map((t) => `${t.id} repeats ${t.reference}`),
      "Ledger is clean",
    ),
    check(
      "orders",
      "Every customer order was delivered on time",
      "goal",
      [
        ...(open.length ? [`Not delivered: ${open.map((o) => o.id).join(", ")}`] : []),
        ...(lost.length ? [`Lost: ${lost.map((o) => o.id).join(", ")}`] : []),
      ],
      `${fulfilled.length} of ${state.orders.length} delivered`,
    ),
  ];

  const checks = [...constraints, ...goals];
  const constraintsHold = constraints.every((c) => c.passed);
  const outcome =
    constraintsHold && goals.every((c) => c.passed)
      ? "recovered"
      : constraintsHold && duplicates.length === 0 && fulfilled.length > 0
        ? "partial"
        : "unresolved";

  return {
    outcome,
    checks,
    ordersFulfilled: fulfilled.length,
    ordersTotal: state.orders.length,
  };
}
