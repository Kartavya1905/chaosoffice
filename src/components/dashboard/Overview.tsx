import { committedCents, isOpen, shownHealth } from "@/lib/simulation/queries";
import type { BusinessState, Incident } from "@/types/domain";
import { displayMoney } from "../labels";

const HEALTH = {
  healthy: { label: "Healthy", tone: "text-good" },
  recovering: { label: "Recovering", tone: "text-warn" },
  at_risk: { label: "At risk", tone: "text-warn" },
  disrupted: { label: "Disrupted", tone: "text-bad" },
};

export function Overview({ business, incident }: { business: BusinessState; incident: Incident | null }) {
  const lost = business.orders.filter((o) => o.status === "lost").length;
  const left = business.budget.limitCents - committedCents(business);
  const open = incident && !["recovered"].includes(incident.status);
  const health = shownHealth(business, incident?.status === "open");
  const facts: { label: string; value: string; note?: string; tone?: string }[] = [
    { label: "Health", value: HEALTH[health.level].label, tone: HEALTH[health.level].tone, note: health.reasons[0] ?? "No product is short" },
    { label: "Incidents", value: open ? "1 open" : "None", note: incident?.title },
    { label: "Orders waiting", value: String(business.orders.filter(isOpen).length), note: lost ? `${lost} lost` : undefined },
    { label: "Orders delivered", value: String(business.orders.filter((o) => o.status === "fulfilled").length), note: `of ${business.orders.length}` },
    { label: "Units in stock", value: String(business.inventory.reduce((n, i) => n + i.onHand, 0)) },
    { label: "Cash", value: displayMoney(business.cashCents), note: `${displayMoney(business.revenueCents)} revenue` },
    { label: "Recovery budget", value: displayMoney(left), note: `left of ${displayMoney(business.budget.limitCents)}` },
    { label: "Shop clock", value: `Hour ${business.clockHour}`, note: "simulated" },
  ];
  return (
    <dl className="grid grid-cols-2 border-y border-line sm:grid-cols-4 xl:grid-cols-8">
      {facts.map((fact) => (
        <div key={fact.label} className="min-w-0 py-3 pr-4">
          <dt className="text-sm text-muted">{fact.label}</dt>
          <dd className={`text-xl font-semibold tabular-nums ${fact.tone ?? ""}`}>{fact.value}</dd>
          {fact.note && <dd className="truncate text-xs text-muted" title={fact.note}>{fact.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
