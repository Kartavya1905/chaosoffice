import * as THREE from "three";
import type { BenchmarkReport } from "@/lib/benchmarks/types";
import { STATUS_LABELS, isBusy, type AgentStatus, type AgentVisual } from "@/lib/immersive/state-adapter";
import { DEPARTMENT_LIST, DEPARTMENTS } from "@/lib/immersive/office-config";
import { committedCents, isOpen, productName, shownHealth, stockPositions, supplierName } from "@/lib/simulation/queries";
import type { AgentRole, BusinessState, ExecutionEvent, Incident, RunOutcome } from "@/types/domain";
import { ACTOR_NAMES, OUTCOMES, displayMoney } from "../labels";

/** A canvas shown on a surface. It is redrawn only when its data changes, never per frame. */
export class Screen {
  readonly texture: THREE.CanvasTexture;
  private readonly context: CanvasRenderingContext2D;

  constructor(readonly width: number, readonly height: number) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    this.context = canvas.getContext("2d")!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  /** Screens repaint a few milliseconds per frame, so a burst of events never stalls the picture. */
  queue(draw: (pen: Pen) => void) {
    if (waiting.size === 0) requestAnimationFrame(paintNext);
    waiting.set(this, draw);
  }

  paint(draw: (pen: Pen) => void) {
    this.context.clearRect(0, 0, this.width, this.height);
    draw(new Pen(this.context, this.width, this.height));
    this.texture.needsUpdate = true;
  }

  dispose() {
    waiting.delete(this);
    this.texture.dispose();
  }
}

const waiting = new Map<Screen, (pen: Pen) => void>();
function paintNext() {
  const started = performance.now();
  for (const [screen, draw] of waiting) {
    waiting.delete(screen);
    screen.paint(draw);
    if (performance.now() - started > 4) break;
  }
  if (waiting.size > 0) requestAnimationFrame(paintNext);
}

export const INK = "#0d1826";
const TEXT = "#eef4f8";
const DIM = "#93a8ba";
const RULE = "#24384c";
const GOOD = "#5fd39a";
const WARN = "#f5c04f";
const BAD = "#ff7b6b";

export const STATUS_COLORS: Record<AgentStatus, string> = {
  idle: "#7d92a5",
  thinking: "#f5c04f",
  working: "#ffffff",
  approval: "#f5c04f",
  communicating: "#ffffff",
  retry: "#ffa045",
  error: "#ff6a5a",
  done: "#5fd39a",
  failed: "#ff6a5a",
};

let family = "";
const fontFamily = () => (family ||= getComputedStyle(document.body).fontFamily || "sans-serif");

export class Pen {
  constructor(readonly c: CanvasRenderingContext2D, readonly w: number, readonly h: number) {}

  fill(color: string, x = 0, y = 0, w = this.w, h = this.h, radius = 0) {
    this.c.fillStyle = color;
    this.c.beginPath();
    this.c.roundRect(x, y, w, h, radius);
    this.c.fill();
  }

  /** Draws one line, shortened with an ellipsis if it is too long. Returns its width. */
  text(value: string, x: number, y: number, size: number, color = TEXT, options: { weight?: number; align?: CanvasTextAlign; max?: number } = {}) {
    const { weight = 500, align = "left", max = Infinity } = options;
    this.c.font = `${weight} ${size}px ${fontFamily()}`;
    this.c.textAlign = align;
    this.c.textBaseline = "alphabetic";
    this.c.fillStyle = color;
    let shown = value;
    while (shown.length > 1 && this.c.measureText(shown).width > max) shown = `${shown.slice(0, -2).trimEnd()}…`;
    this.c.fillText(shown, x, y);
    return this.c.measureText(shown).width;
  }

  /** Wraps text over at most `lines` lines. Returns the y of the next line. */
  wrap(value: string, x: number, y: number, size: number, max: number, lines: number, color = TEXT, weight = 500) {
    this.c.font = `${weight} ${size}px ${fontFamily()}`;
    const words = value.split(/\s+/);
    let line = "";
    let used = 0;
    while (words.length) {
      const next = line ? `${line} ${words[0]}` : words[0];
      if (!line || this.c.measureText(next).width <= max) {
        line = next;
        words.shift();
        if (words.length) continue;
      }
      used += 1;
      const last = used === lines && words.length > 0;
      this.text(last ? `${line} ${words.join(" ")}` : line, x, y, size, color, { weight, max });
      y += size * 1.28;
      if (last) break;
      line = "";
    }
    return y;
  }

  bar(x: number, y: number, w: number, h: number, share: number, color: string) {
    this.fill(RULE, x, y, w, h, h / 2);
    if (share > 0) this.fill(color, x, y, Math.max(h, w * Math.min(1, share)), h, h / 2);
  }
}

const ORDER_STATUS = {
  pending: ["Waiting", WARN],
  reserved: ["Reserved", "#7cc4ff"],
  fulfilled: ["Delivered", GOOD],
  lost: ["Lost", BAD],
} as const;
const PURCHASE_STATUS = {
  proposed: ["Proposed", WARN],
  approved: ["Approved", "#7cc4ff"],
  rejected: ["Rejected", BAD],
  ordered: ["On the way", TEXT],
  received: ["Received", GOOD],
  cancelled: ["Cancelled", BAD],
} as const;

function header(p: Pen, role: AgentRole, title: string, right?: string) {
  p.fill(INK);
  p.fill(DEPARTMENTS[role].accent, 0, 0, p.w, 10);
  p.text(title, 40, 74, 42, TEXT, { weight: 650 });
  if (right) p.text(right, p.w - 40, 72, 32, DIM, { align: "right" });
}

/** The records one department's screen shows. It is redrawn only when these change. */
export function departmentRecords(role: AgentRole, shop: BusinessState, events: readonly ExecutionEvent[]) {
  const records = {
    inventory: [shop.clockHour, stockPositions(shop)],
    procurement: [shop.clockHour, shop.suppliers, shop.faults, shop.purchaseOrders],
    finance: [shop.clockHour, shop.cashCents, shop.budget, shop.authorizations, shop.purchaseOrders, shop.transactions],
    operations: [shop.orders],
    verification: [events.findLast((e) => e.type === "verification")?.seq],
  };
  return JSON.stringify(records[role]);
}

/** What each department watches, read straight from the shop's records. */
export function drawDepartment(p: Pen, role: AgentRole, shop: BusinessState, events: readonly ExecutionEvent[]) {
  const { accent } = DEPARTMENTS[role];
  switch (role) {
    case "inventory": {
      header(p, role, "Stock levels", `Hour ${shop.clockHour}`);
      const columns: [string, number][] = [["In stock", 470], ["Held", 600], ["Needed", 745], ["Coming", 875], ["Short", 984]];
      for (const [name, x] of columns) p.text(name, x, 134, 26, DIM, { align: "right" });
      stockPositions(shop).forEach((item, i) => {
        const y = 196 + i * 102;
        p.text(productName(shop, item.productId), 40, y, 34, TEXT, { weight: 600, max: 300 });
        p.bar(40, y + 20, 944, 16, item.onHand / 40, item.shortage ? BAD : accent);
        for (const [value, x, tone] of [
          [item.onHand, 470, TEXT],
          [item.reserved, 600, item.reserved ? "#7cc4ff" : DIM],
          [item.needed, 745, item.needed ? TEXT : DIM],
          [item.incoming, 875, item.incoming ? TEXT : DIM],
          [item.shortage, 984, item.shortage ? BAD : DIM],
        ] as const)
          p.text(String(value), x, y, 36, tone, { align: "right", weight: 650 });
      });
      break;
    }
    case "procurement": {
      header(p, role, "Suppliers and purchases", `Hour ${shop.clockHour}`);
      shop.suppliers.forEach((s, i) => {
        const x = 40 + i * 238;
        const down = shop.faults.some((f) => f.supplierId === s.id && f.remainingFailures !== 0);
        const [label, tone] = s.status === "closed" ? ["Closed", BAD] : down ? ["System down", WARN] : ["Open", GOOD];
        const fastest = Math.min(...s.offers.map((o) => o.leadTimeHours));
        p.fill("#142538", x, 98, 224, 142, 12);
        p.wrap(s.name, x + 16, 128, 23, 200, 2, TEXT, 600);
        p.text(label, x + 16, 190, 24, tone, { weight: 600 });
        p.text(`${s.offers.length} product${s.offers.length === 1 ? "" : "s"}, ${fastest} h`, x + 16, 221, 22, DIM);
      });
      const recent = shop.purchaseOrders.slice(-4).reverse();
      recent.forEach((po, i) => {
        const y = 296 + i * 86;
        const [label, tone] = PURCHASE_STATUS[po.status];
        p.text(po.id, 40, y, 31, accent, { weight: 650 });
        p.text(`${po.quantity} × ${productName(shop, po.productId)}`, 150, y, 31, TEXT, { max: 440, weight: 600 });
        p.text(`${supplierName(shop, po.supplierId)}${po.recovery ? "" : ", ordered before the crisis"}`, 150, y + 32, 23, DIM, { max: 640 });
        p.text(displayMoney(po.costCents), 764, y, 31, TEXT, { align: "right" });
        p.text(po.status === "ordered" ? `Due hour ${po.arrivesAtHour}` : label, 984, y, 31, tone, { align: "right" });
        p.fill(RULE, 40, y + 46, 944, 2);
      });
      break;
    }
    case "finance": {
      header(p, role, "Cash and spending", `Hour ${shop.clockHour}`);
      const committed = committedCents(shop);
      p.text("Cash", 40, 132, 28, DIM);
      p.text(displayMoney(shop.cashCents), 40, 200, 62, TEXT, { weight: 700 });
      p.text("Recovery budget left", 540, 132, 28, DIM);
      p.text(displayMoney(shop.budget.limitCents - committed), 540, 200, 62, accent, { weight: 700 });
      p.bar(40, 230, 944, 22, shop.budget.limitCents ? committed / shop.budget.limitCents : 0, accent);
      p.text(`${displayMoney(committed)} of ${displayMoney(shop.budget.limitCents)} used`, 40, 292, 28, DIM);
      const count = (d: string) => shop.authorizations.filter((a) => a.decision === d).length;
      const waiting = shop.purchaseOrders.filter((po) => po.status === "proposed").length;
      p.text(`${waiting} waiting, ${count("approved")} approved, ${count("rejected")} rejected`, 984, 292, 28, waiting ? WARN : DIM, { align: "right" });
      shop.transactions.slice(-4).reverse().forEach((t, i) => {
        const y = 366 + i * 62;
        p.text(t.memo, 40, y, 30, TEXT, { max: 690 });
        p.text(displayMoney(t.amountCents), 984, y, 30, t.amountCents < 0 ? BAD : GOOD, { align: "right", weight: 600 });
        p.fill(RULE, 40, y + 19, 944, 2);
      });
      break;
    }
    case "operations": {
      const done = shop.orders.filter((o) => o.status === "fulfilled").length;
      header(p, role, "Customer orders", `${done} of ${shop.orders.length} delivered`);
      const rank = { reserved: 0, pending: 1, lost: 2, fulfilled: 3 };
      const list = [...shop.orders].sort((a, b) => rank[a.status] - rank[b.status] || a.dueAtHour - b.dueAtHour);
      const step = Math.min(60, 486 / list.length);
      list.forEach((o, i) => {
        const y = 140 + i * step;
        const [label, tone] = ORDER_STATUS[o.status];
        const size = Math.min(31, step * 0.62);
        p.text(o.id.replace("ORD-", ""), 40, y, size, accent, { weight: 650 });
        p.text(o.customer, 142, y, size, TEXT, { max: 300 });
        p.text(`${o.lines.reduce((n, l) => n + l.quantity, 0)} units`, 560, y, size, DIM, { align: "right" });
        p.text(`Due hour ${o.dueAtHour}`, 770, y, size, DIM, { align: "right" });
        p.text(label, 984, y, size, tone, { align: "right", weight: 600 });
        p.fill(RULE, 40, y + step * 0.3, 944, 2);
      });
      break;
    }
    case "verification": {
      const last = events.findLast((e) => e.type === "verification");
      const report = last?.type === "verification" ? last.report : null;
      const passed = report?.checks.filter((c) => c.passed).length;
      header(p, role, "Independent checks", report ? `${passed} of ${report.checks.length} passed` : undefined);
      if (!report) {
        p.text("No check has run yet.", 40, 200, 40, TEXT, { weight: 600 });
        p.wrap("When agents say they are finished, code recomputes cash, stock, approvals and orders from the records.", 40, 262, 32, 940, 4, DIM);
        break;
      }
      report.checks.forEach((check, i) => {
        const y = 146 + i * 66;
        p.fill(check.passed ? GOOD : BAD, 40, y - 25, 30, 30, 15);
        p.text(check.passed ? "✓" : "✕", 55, y - 2, 23, INK, { align: "center", weight: 800 });
        p.text(check.label, 92, y, 31, TEXT, { max: 890 });
        if (!check.passed) p.text(check.detail, 92, y + 29, 24, BAD, { max: 890 });
      });
    }
  }
}

/** The second monitor: what this agent is doing, in its own recorded words. */
export function drawActivity(p: Pen, agent: AgentVisual) {
  header(p, agent.role, `${ACTOR_NAMES[agent.role]} Agent`);
  const tone = STATUS_COLORS[agent.status];
  p.fill(tone, 40, 108, 22, 22, 11);
  p.text(STATUS_LABELS[agent.status], 78, 130, 36, tone, { weight: 650 });
  if (agent.toolCalls) p.text(`${agent.toolCalls} tool call${agent.toolCalls === 1 ? "" : "s"}${agent.retries ? `, ${agent.retries} retr${agent.retries === 1 ? "y" : "ies"}` : ""}`, p.w - 40, 130, 28, DIM, { align: "right" });
  if (agent.seq < 0) {
    p.wrap("Waiting for work. This screen fills in when the orchestrator calls this agent.", 40, 210, 34, 940, 3, DIM);
    return;
  }
  let y = 200;
  const row = (label: string, value: string | null, lines: number, color = TEXT) => {
    if (!value || y > p.h - 50) return;
    p.text(label, 40, y, 25, DIM);
    y = p.wrap(value, 40, y + 38, 32, 944, lines, color) + 18;
  };
  row("Called because", agent.task, 1);
  row("Decided", agent.decision, 2);
  row(agent.tool ?? "Result", agent.error ?? agent.result, 2, agent.error ? BAD : GOOD);
  row(agent.message ? `Message to ${ACTOR_NAMES[agent.message.to]}` : "", agent.message?.text ?? null, 2);
}

export interface WallData {
  shop: BusinessState;
  incident: Incident | null;
  outcome: RunOutcome | null;
  running: boolean;
  agents: Record<AgentRole, AgentVisual>;
  latest: string | null;
}

const OUTCOME_TONES: Record<RunOutcome, string> = { recovered: GOOD, partial: WARN, unresolved: BAD };

export function drawBusinessWall(p: Pen, { shop, incident, outcome, running, agents, latest }: WallData) {
  p.fill(INK);
  const health = shownHealth(shop, incident !== null && outcome === null);
  const tone = { healthy: GOOD, recovering: WARN, at_risk: WARN, disrupted: BAD }[health.level];
  const headline = outcome ? OUTCOMES[outcome].title : incident ? incident.title : "Open for business";
  const color = outcome ? OUTCOME_TONES[outcome] : incident ? BAD : GOOD;
  p.fill(color, 0, 0, p.w, 14);
  p.text("Operations", 60, 92, 40, DIM);
  p.text(headline, 60, 184, 88, color, { weight: 700, max: 1400 });
  p.text(running ? "Recovery in progress" : outcome ? "Checked independently" : incident ? "Waiting" : "No incident", p.w - 60, 92, 40, running ? WARN : DIM, { align: "right" });
  p.text(`Hour ${shop.clockHour}`, p.w - 60, 184, 64, TEXT, { align: "right", weight: 650 });

  const waiting = shop.orders.filter(isOpen).length;
  const count = (s: string) => shop.orders.filter((o) => o.status === s).length;
  const busy = Object.values(agents).filter((a) => isBusy(a.status));
  const facts: [string, string, string, string][] = [
    ["Health", { healthy: "Healthy", recovering: "Recovering", at_risk: "At risk", disrupted: "Disrupted" }[health.level], health.reasons[0] ?? "No product is short", tone],
    ["Cash", displayMoney(shop.cashCents), `${displayMoney(shop.revenueCents)} revenue`, TEXT],
    ["Orders delivered", `${count("fulfilled")} of ${shop.orders.length}`, `${waiting} waiting${count("lost") ? `, ${count("lost")} lost` : ""}`, count("lost") ? WARN : TEXT],
    ["Agents active", String(busy.length), busy[0] ? ACTOR_NAMES[busy[0].role] : "None working", TEXT],
  ];
  facts.forEach(([label, value, note, valueTone], i) => {
    const x = 60 + i * 486;
    p.fill("#142538", x, 236, 466, 222, 18);
    p.text(label, x + 30, 288, 34, DIM);
    p.text(value, x + 30, 370, 66, valueTone, { weight: 700, max: 410 });
    p.text(note, x + 30, 426, 32, DIM, { max: 410 });
  });
  p.text("Stock", 60, 528, 38, DIM);
  stockPositions(shop).forEach((item, i) => {
    const y = 584 + i * 58;
    p.text(productName(shop, item.productId), 60, y, 34, TEXT, { max: 240 });
    p.bar(310, y - 22, 480, 20, item.onHand / 40, item.shortage ? BAD : "#4a9df0");
    p.text(String(item.onHand), 850, y, 34, TEXT, { align: "right", weight: 650 });
    if (item.shortage) p.text(`${item.shortage} short`, 880, y, 30, BAD);
  });
  p.text("Departments", 1070, 528, 38, DIM);
  DEPARTMENT_LIST.forEach(({ role, accent }, i) => {
    const y = 584 + i * 48;
    p.fill(accent, 1070, y - 24, 26, 26, 6);
    p.text(ACTOR_NAMES[role], 1112, y, 34, TEXT);
    p.text(STATUS_LABELS[agents[role].status], p.w - 60, y, 34, STATUS_COLORS[agents[role].status], { align: "right" });
  });
  p.fill(RULE, 60, 826, p.w - 120, 2);
  p.text(latest ?? "Go to the manager station to break the business.", 60, 876, 36, latest ? TEXT : DIM, { max: p.w - 120 });
}

export function drawManager(p: Pen, { incident, outcome, running, latest }: WallData) {
  p.fill(INK);
  const color = outcome ? OUTCOME_TONES[outcome] : incident ? BAD : GOOD;
  p.fill(color, 0, 0, 14, p.h);
  p.text("Manager station", 50, 62, 34, DIM);
  p.text(outcome ? OUTCOMES[outcome].title : incident ? incident.title : "Business as usual", 50, 142, 64, color, { weight: 700, max: 920 });
  p.wrap(running ? (latest ?? "The recovery is starting.") : outcome ? "Press E to try another disruption." : "Press E to choose what goes wrong.", 50, 204, 38, 920, 3, TEXT);
}

export function drawBenchmark(p: Pen, report: BenchmarkReport | null) {
  p.fill(INK);
  p.fill("#4a9df0", 0, 0, p.w, 10);
  p.text("How the three approaches compare", 50, 88, 50, TEXT, { weight: 700 });
  if (!report?.results.length) {
    p.text("Not measured yet", 50, 190, 40, DIM);
    return;
  }
  p.text("Recorded benchmark, one run per disruption", 50, 138, 30, DIM);
  (["rules", "solo", "team"] as const).forEach((strategy, i) => {
    const runs = report.results.filter((r) => r.strategy === strategy);
    const won = runs.filter((r) => r.outcome === "recovered").length;
    const sum = (k: "ordersRecovered" | "ordersTotal") => runs.reduce((n, r) => n + r.metrics[k], 0);
    const y = 226 + i * 122;
    p.text({ rules: "Fixed rules", solo: "One AI agent", team: "AI team" }[strategy], 50, y, 42, TEXT, { weight: 600 });
    p.bar(390, y - 34, 400, 40, runs.length ? won / runs.length : 0, ["#8fa5b8", "#4a9df0", "#a67af0"][i]);
    p.text(`${won} of ${runs.length} recovered`, 820, y, 36, TEXT);
    p.text(`${sum("ordersRecovered")} of ${sum("ordersTotal")} orders`, 820, y + 40, 28, DIM);
  });
}

export function drawDirectory(p: Pen) {
  p.fill("#16243a");
  p.text("Directory", 44, 92, 62, TEXT, { weight: 700 });
  p.text("Left", 44, 170, 30, DIM);
  const list = (side: number, y: number) =>
    DEPARTMENT_LIST.filter((d) => d.side === side).forEach(({ role, accent }, i) => {
      p.fill(accent, 44, y + i * 66 - 28, 32, 32, 8);
      p.text(ACTOR_NAMES[role], 96, y + i * 66, 42, TEXT, { weight: 600 });
    });
  list(-1, 224);
  p.text("Right", 44, 440, 30, DIM);
  list(1, 494);
  p.text("Meeting room", 96, 626, 42, TEXT, { weight: 600 });
  p.fill("#7d92a5", 44, 598, 32, 32, 8);
  p.text("Ahead", 44, 710, 30, DIM);
  p.fill("#d6352b", 44, 736, 32, 32, 16);
  p.text("Manager station", 96, 764, 42, TEXT, { weight: 600 });
  p.fill(RULE, 44, 812, p.w - 88, 3);
  p.wrap("Start at the manager station. Break something, then walk around and watch the agents repair it.", 44, 868, 32, p.w - 88, 5, DIM);
}

export function drawBrand(p: Pen) {
  ["Break the", "business."].forEach((line, i) => p.text(line, 24, 128 + i * 128, 128, "#fff7ea", { weight: 700 }));
  ["Watch AI", "rebuild it."].forEach((line, i) => p.text(line, 24, 392 + i * 128, 128, "#ffb765", { weight: 700 }));
}

export function drawGate(p: Pen) {
  p.text("ChaosOffice", p.w / 2, p.h * 0.82, 112, "#fff7ea", { weight: 700, align: "center" });
}

/** Arrows on the floor from the entrance to the manager station. */
export function drawGuide(p: Pen) {
  p.c.lineCap = p.c.lineJoin = "round";
  p.c.lineWidth = 7;
  const steps = 9;
  for (let i = 0; i < steps; i += 1) {
    const y = 40 + (i * (p.h - 80)) / (steps - 1);
    p.c.strokeStyle = `rgba(255,183,101,${0.35 + (0.5 * (steps - i)) / steps})`;
    p.c.beginPath();
    p.c.moveTo(p.w / 2 - 18, y + 9);
    p.c.lineTo(p.w / 2, y - 9);
    p.c.lineTo(p.w / 2 + 18, y + 9);
    p.c.stroke();
  }
}

/** Three prints by the door that say what this place is for. */
export function drawPrint(p: Pen, index: 0 | 1 | 2) {
  const [paper, ink, title, body] = [
    ["#f1e4d2", "#b4391f", "Break it", "Cancel a supplier, flood the shop with orders, cut the budget."],
    ["#dbe6ee", "#1f4f80", "Watch it", "Five agents buy, approve, reserve and ship. Every step is recorded."],
    ["#e4dcf0", "#5a3b91", "Check it", "Plain code recounts the cash and the stock. Agents cannot mark their own work."],
  ][index];
  p.fill(paper);
  p.c.strokeStyle = ink;
  p.c.fillStyle = ink;
  p.c.lineWidth = 16;
  p.c.lineCap = p.c.lineJoin = "round";
  const x = p.w - 190;
  p.c.beginPath();
  if (index === 0) {
    p.c.moveTo(x + 34, 60);
    p.c.lineTo(x - 40, 180);
    p.c.lineTo(x + 40, 180);
    p.c.lineTo(x - 30, 300);
  } else if (index === 1) {
    p.c.ellipse(x, 180, 110, 66, 0, 0, Math.PI * 2);
    p.c.moveTo(x + 30, 180);
    p.c.arc(x, 180, 30, 0, Math.PI * 2);
  } else {
    p.c.arc(x, 180, 104, 0, Math.PI * 2);
    p.c.moveTo(x - 46, 184);
    p.c.lineTo(x - 10, 222);
    p.c.lineTo(x + 50, 142);
  }
  p.c.stroke();
  p.text(title, 50, 210, 108, ink, { weight: 750 });
  p.wrap(body, 50, 340, 38, p.w - 100, 3, "#26303c");
}

export function drawSign(p: Pen, text: string, color: string, size: number, align: CanvasTextAlign = "center") {
  p.text(text, align === "center" ? p.w / 2 : 20, p.h / 2 + size * 0.35, size, color, { weight: 650, align });
}

/** The small label over an agent's head. */
export function drawChip(p: Pen, agent: AgentVisual) {
  const tone = STATUS_COLORS[agent.status];
  const detail = isBusy(agent.status) && agent.tool ? agent.tool : STATUS_LABELS[agent.status];
  p.c.font = `600 44px ${fontFamily()}`;
  const width = Math.min(p.w, p.c.measureText(detail).width + 116);
  const x = (p.w - width) / 2;
  p.fill("rgba(13,24,38,0.9)", x, 8, width, p.h - 16, 40);
  p.fill(tone, x + 32, p.h / 2 - 13, 26, 26, 13);
  p.text(detail, x + 76, p.h / 2 + 16, 44, TEXT, { weight: 600, max: width - 100 });
}
