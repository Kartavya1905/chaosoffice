import { productName, stockPositions, supplierName } from "@/lib/simulation/queries";
import type { BusinessState, OrderStatus, PurchaseOrderStatus } from "@/types/domain";
import { displayMoney } from "../labels";

const ORDER: Record<OrderStatus, [string, string]> = {
  pending: ["Waiting", "text-muted"],
  reserved: ["Stock held", "text-warn"],
  fulfilled: ["Delivered", "text-good"],
  lost: ["Lost", "text-bad"],
};
const PURCHASE: Record<PurchaseOrderStatus, [string, string]> = {
  proposed: ["Proposed", "text-warn"],
  approved: ["Approved", "text-warn"],
  rejected: ["Rejected", "text-bad"],
  ordered: ["On the way", "text-ink"],
  received: ["Received", "text-good"],
  cancelled: ["Cancelled", "text-bad"],
};

function Table({ title, head, rows }: { title: string; head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="min-w-0">
      <h3 className="mb-2 font-semibold">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-muted">
              {head.map((h) => (
                <th key={h} scope="col" className="py-1.5 pr-3 font-normal">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((cells, i) => (
              <tr key={i} className="border-t border-line align-top">
                {cells.map((cell, j) => (
                  <td key={j} className="py-2 pr-3 tabular-nums">{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Records({ business }: { business: BusinessState }) {
  return (
    <section aria-labelledby="records">
      <h2 id="records" className="text-2xl font-semibold">Inside the business</h2>
      <p className="mt-1 text-muted">The live records the agents read and change.</p>
      <div className="mt-6 grid gap-10 lg:grid-cols-2 xl:grid-cols-[5fr_3fr_4fr]">
        <Table
          title="Customer orders"
          head={["Order", "Items", "Due", "Status"]}
          rows={business.orders.map((o) => [
            <span key="c" className="block">{o.customer}<span className="block text-xs text-muted">{o.id}</span></span>,
            o.lines.map((l) => `${l.quantity} × ${productName(business, l.productId)}`).join(", "),
            <span key="d" className="whitespace-nowrap">Hour {o.dueAtHour}</span>,
            <span key="s" className={`whitespace-nowrap ${ORDER[o.status][1]}`}>{ORDER[o.status][0]}</span>,
          ])}
        />
        <Table
          title="Stock"
          head={["Product", "On hand", "Held", "Needed", "Short"]}
          rows={stockPositions(business).map((p) => [
            productName(business, p.productId),
            p.onHand,
            p.reserved,
            p.needed,
            <span key="s" className={p.shortage ? "font-semibold text-bad" : ""}>{p.shortage}</span>,
          ])}
        />
        <Table
          title="Purchases"
          head={["Purchase", "Cost", "Arrives", "Status"]}
          rows={business.purchaseOrders.map((po) => [
            <span key="p" className="block">
              {po.quantity} × {productName(business, po.productId)}
              <span className="block text-xs text-muted">{po.id}, {supplierName(business, po.supplierId)}</span>
            </span>,
            displayMoney(po.costCents),
            po.arrivesAtHour === undefined || po.status === "cancelled" ? "–" : `Hour ${po.arrivesAtHour}`,
            <span key="s" className={PURCHASE[po.status][1]}>{PURCHASE[po.status][0]}</span>,
          ])}
        />
      </div>
    </section>
  );
}
