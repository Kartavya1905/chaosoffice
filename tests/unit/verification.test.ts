import { describe, expect, it } from "vitest";
import { createInitialState } from "@/lib/simulation/seed";
import type { BusinessState } from "@/types/domain";
import { verify } from "@/lib/verification/checks";

/** Each case corrupts the books directly, as a buggy or dishonest agent might. */
const corruptions: [string, (s: BusinessState) => void][] = [
  ["cash", (s) => { s.cashCents += 1; }],
  ["cash", (s) => { s.transactions.push({ ...s.transactions[0], id: "TX-9", reference: "x", amountCents: -500_000 }); s.cashCents -= 500_000; }],
  ["budget", (s) => { s.budget.spentCents = 100; }],
  ["authorization", (s) => { s.purchaseOrders[0].recovery = true; }],
  ["stock", (s) => { s.inventory[0].onHand += 3; }],
  ["stock", (s) => { s.inventory[0].reserved = 2; }],
  ["sales", (s) => { s.orders[0].status = "fulfilled"; }],
];

describe("verify", () => {
  it.each(corruptions)("detects a broken %s record", (id, corrupt) => {
    const state = createInitialState();
    corrupt(state);
    const report = verify(state);
    expect(report.checks.find((c) => c.id === id)?.passed).toBe(false);
    expect(report.outcome).toBe("unresolved");
  });

  it("does not call an untouched business recovered", () => {
    expect(verify(createInitialState()).outcome).toBe("unresolved");
  });
});
