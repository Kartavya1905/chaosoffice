import type { Actor, RunOutcome, Strategy } from "@/types/domain";

export const ACTOR_NAMES: Record<Actor, string> = {
  inventory: "Inventory",
  procurement: "Procurement",
  finance: "Finance",
  operations: "Operations",
  verification: "Verification",
  solo: "Single agent",
  rules: "Fixed rules",
};

export const STRATEGY_NAMES: Record<Strategy, string> = {
  team: "AI team",
  solo: "One AI agent",
  rules: "Fixed rules",
};

export const OUTCOMES: Record<RunOutcome, { title: string; short: string; tone: string }> = {
  recovered: { title: "The business recovered", short: "Recovered", tone: "text-good" },
  partial: { title: "The business partly recovered", short: "Partly recovered", tone: "text-warn" },
  unresolved: { title: "The business did not recover", short: "Not recovered", tone: "text-bad" },
};

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const displayMoney = (cents: number) => money.format(cents / 100);
