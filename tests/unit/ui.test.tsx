import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { Results } from "@/components/dashboard/Results";
import { roomsFrom } from "@/components/office/Office";
import { TOOL_LABELS } from "@/lib/tools/labels";
import { TOOLS } from "@/lib/tools/registry";
import { DEFAULT_LIMITS } from "@/lib/orchestration/context";
import { runRecovery } from "@/lib/orchestration/orchestrator";
import { makeSession } from "../helpers";

const text = (node: React.ReactNode) => renderToStaticMarkup(node).replace(/<[^>]+>/g, " ");

it("every tool has a label and a department that may use it", () => {
  expect(Object.keys(TOOL_LABELS).sort()).toEqual(TOOLS.map((t) => t.name).sort());
  for (const tool of TOOLS) expect(tool.roles).toContain(TOOL_LABELS[tool.name].room);
});

describe("dashboard", () => {
  it("says so when no AI model is connected, and offers only fixed rules", () => {
    const html = renderToStaticMarkup(<Dashboard model={null} benchmark={null} />);
    expect(html).toContain("No AI model connected");
    expect(html.match(/type="radio"[^>]*disabled=""/g)).toHaveLength(2);
  });

  it("shows no results before anything has run", () => {
    const page = text(<Dashboard model="m" benchmark={null} />);
    expect(page).toContain("Open for business");
    expect(page).not.toContain("Independent checks");
    expect(page).not.toContain("How the three approaches compare");
  });
});

it("shows results and room activity taken from a real run", async () => {
  const { session, incident } = makeSession(["supplier_cancellation"]);
  const run = await runRecovery({ session, incident, strategy: "rules", provider: null, limits: DEFAULT_LIMITS, allowFallback: false });
  const page = text(<Results events={run.events} />);
  expect(page).toContain("The business partly recovered");
  expect(page).toContain("7 of 8");
  const rooms = roomsFrom(run.events, false);
  expect(rooms.procurement.tools).toBeGreaterThan(0);
  expect(rooms.verification.tools).toBe(0);
});
