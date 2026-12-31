import type { AgentRole, BusinessState } from "@/types/domain";
import { committedCents } from "@/lib/simulation/queries";

/** Flat SVG scenes. Props in each room are drawn from the live business state. */

const INK = "#17324d";
const WOOD = "#b98254";
const SHIRTS: Record<AgentRole, string> = {
  inventory: "#2f6f8f",
  procurement: "#c2410c",
  finance: "#1d7a55",
  operations: "#8a5a00",
  verification: "#6b4c9a",
};
const HAIR: Record<AgentRole, string> = {
  inventory: "#3b2a20",
  procurement: "#111827",
  finance: "#8b8f97",
  operations: "#7a3e1d",
  verification: "#2b2b2b",
};

function Worker({ role, x, working }: { role: AgentRole; x: number; working: boolean }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <g className={working ? "worker-busy" : undefined}>
        <path d="M-15 104 Q-15 78 0 78 Q15 78 15 104 Z" fill={SHIRTS[role]} />
        <circle cx="0" cy="65" r="11" fill="#e8b48f" />
        <path d="M-12 64 Q-12 51 0 51 Q12 51 12 64 Q6 57 -2 58 Q-8 59 -12 64 Z" fill={HAIR[role]} />
        <circle cx="-4" cy="66" r="1.4" fill={INK} />
        <circle cx="4" cy="66" r="1.4" fill={INK} />
      </g>
      <rect x="-34" y="100" width="68" height="5" rx="1" fill={WOOD} />
      <rect x="-30" y="105" width="4" height="19" fill={WOOD} />
      <rect x="26" y="105" width="4" height="19" fill={WOOD} />
      <rect x="8" y="84" width="22" height="15" rx="1.5" fill={INK} />
      <rect x="10" y="86" width="18" height="11" fill={working ? "#ffd9a8" : "#48627a"} />
      <rect x="17" y="99" width="4" height="2" fill={INK} />
    </g>
  );
}

function Box({ x, y, tint = "#d9a56f" }: { x: number; y: number; tint?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="13" height="11" rx="1" fill={tint} />
      <rect x="5" width="3" height="11" fill="#fff" opacity=".5" />
    </g>
  );
}

function Shelves({ business }: { business: BusinessState }) {
  return (
    <g>
      {business.inventory.slice(0, 4).map((item, row) => {
        const boxes = Math.min(8, Math.ceil(item.onHand / 5));
        const y = 24 + row * 25;
        return (
          <g key={item.productId}>
            {Array.from({ length: boxes }, (_, i) => (
              <Box key={i} x={24 + i * 15} y={y} tint={["#e0b04c", "#7fb2cc", "#d98f6f", "#a9b86a"][row]} />
            ))}
            <rect x="18" y={y + 11} width="128" height="3" fill={INK} />
          </g>
        );
      })}
      <rect x="18" y="20" width="3" height="104" fill={INK} />
      <rect x="143" y="20" width="3" height="104" fill={INK} />
    </g>
  );
}

function Parcels({ business }: { business: BusinessState }) {
  const shipped = business.orders.filter((o) => o.status === "fulfilled").length;
  const waiting = business.purchaseOrders.some((po) => po.status === "ordered");
  return (
    <g>
      <rect x="172" y="28" width="110" height="96" fill="#8fa3b3" />
      <rect x="178" y="34" width="98" height="90" fill="#cfe3ec" />
      {waiting && (
        <g>
          <rect x="190" y="62" width="50" height="44" rx="2" fill="#fff" stroke={INK} strokeWidth="2" />
          <path d="M240 76h16l10 14v16h-26z" fill="#c2410c" />
          <rect x="245" y="80" width="10" height="9" fill="#cfe3ec" />
          <circle cx="204" cy="109" r="8" fill={INK} />
          <circle cx="252" cy="109" r="8" fill={INK} />
        </g>
      )}
      {Array.from({ length: Math.min(12, shipped) }, (_, i) => (
        <Box key={i} x={14 + (i % 4) * 14} y={113 - Math.floor(i / 4) * 12} />
      ))}
    </g>
  );
}

function BudgetChart({ business }: { business: BusinessState }) {
  const { limitCents } = business.budget;
  const left = Math.max(0, limitCents - committedCents(business));
  const share = limitCents ? left / limitCents : 0;
  return (
    <g>
      <rect x="24" y="70" width="58" height="54" rx="4" fill="#5d7386" />
      <rect x="30" y="76" width="46" height="42" rx="2" fill="#7d93a5" />
      <circle cx="53" cy="97" r="11" fill="#dfe6ea" stroke={INK} strokeWidth="2" />
      <path d="M53 88v18M44 97h18" stroke={INK} strokeWidth="2" />
      <rect x="24" y="24" width="86" height="30" rx="2" fill="#fff" stroke={INK} strokeWidth="2" />
      <rect x="30" y="35" width="74" height="8" fill="#dfe6ea" />
      <rect x="30" y="35" width={74 * share} height="8" fill="#1d7a55" />
    </g>
  );
}

function SupplierBoard({ business }: { business: BusinessState }) {
  return (
    <g>
      <rect x="20" y="22" width="104" height="58" rx="2" fill="#fff" stroke={INK} strokeWidth="2" />
      {business.suppliers.map((s, i) => {
        const failing = business.faults.some((f) => f.supplierId === s.id && f.remainingFailures !== 0);
        const color = s.status === "closed" ? "#b3261e" : failing ? "#d9822b" : "#1d7a55";
        return (
          <g key={s.id} transform={`translate(28 ${31 + i * 12})`}>
            <circle cx="4" cy="3" r="4" fill={color} />
            <rect x="14" y="1" width={[70, 58, 64, 46][i]} height="4" fill="#a8b6c1" />
          </g>
        );
      })}
      <rect x="40" y="110" width="26" height="14" rx="2" fill="#5d7386" />
      <rect x="82" y="104" width="22" height="20" fill="#5e8c61" rx="8" />
    </g>
  );
}

function AuditWall({ passed }: { passed: boolean | null }) {
  const mark = passed === null ? "#a8b6c1" : passed ? "#1d7a55" : "#b3261e";
  return (
    <g>
      <rect x="28" y="22" width="60" height="76" rx="2" fill="#fff" stroke={INK} strokeWidth="2" />
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i} transform={`translate(36 ${32 + i * 13})`}>
          <rect width="7" height="7" rx="1" fill={mark} />
          <rect x="13" y="2" width="30" height="3" fill="#a8b6c1" />
        </g>
      ))}
      <circle cx="116" cy="52" r="14" fill="none" stroke={INK} strokeWidth="4" />
      <path d="M126 63l12 13" stroke={INK} strokeWidth="5" strokeLinecap="round" />
    </g>
  );
}

export function Scene({
  role,
  business,
  working,
  passed,
}: {
  role: AgentRole;
  business: BusinessState;
  working: boolean;
  passed: boolean | null;
}) {
  const at = { inventory: 210, procurement: 210, finance: 200, operations: 116, verification: 212 }[role];
  return (
    <svg viewBox="0 0 300 130" className="block w-full" aria-hidden="true">
      {role === "inventory" && <Shelves business={business} />}
      {role === "operations" && <Parcels business={business} />}
      {role === "finance" && <BudgetChart business={business} />}
      {role === "procurement" && <SupplierBoard business={business} />}
      {role === "verification" && <AuditWall passed={passed} />}
      <Worker role={role} x={at} working={working} />
      <rect x="0" y="124" width="300" height="6" fill={INK} opacity=".18" />
    </svg>
  );
}
