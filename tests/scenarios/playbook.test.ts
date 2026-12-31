import { describe, expect, it } from "vitest";
import { DEFAULT_LIMITS } from "@/lib/orchestration/context";
import { runRecovery } from "@/lib/orchestration/orchestrator";
import { operationalHealth } from "@/lib/simulation/queries";
import { DISRUPTIONS } from "@/types/domain";
import { makeSession } from "../helpers";

const recover = async (kinds: Parameters<typeof makeSession>[0]) => {
  const { session, incident } = makeSession(kinds);
  const run = await runRecovery({
    session,
    incident,
    strategy: "rules",
    provider: null,
    limits: DEFAULT_LIMITS,
    allowFallback: false,
    wait: async () => {},
  });
  return { run, session };
};

describe.each(DISRUPTIONS)("%s", (kind) => {
  it("really harms the business, and the playbook ends without breaking a rule", async () => {
    const { state } = makeSession([kind]);
    expect(operationalHealth(state).level).toBe("disrupted");

    const { run } = await recover([kind]);
    expect(run.status).toBe("finished");
    expect(run.metrics!.constraintViolations).toBe(0);
    expect(run.events.at(-1)).toMatchObject({ type: "run_finished", outcome: run.outcome });
    expect(run.model).toBeNull();
    expect(run.events.some((e) => e.type === "decision" && e.source === "model")).toBe(false);
  });
});

it("reports a missed deadline as partial, not as recovered", async () => {
  const { run } = await recover(["supplier_cancellation"]);
  expect(run.outcome).toBe("partial");
  expect(run.metrics!.ordersLost).toBe(1);
});

it("survives every disruption at once and still balances the books", async () => {
  const { run } = await recover([...DISRUPTIONS]);
  expect(run.metrics!.constraintViolations).toBe(0);
  expect(run.outcome).not.toBe("recovered");
});

it("is deterministic", async () => {
  const [a, b] = await Promise.all([recover(["demand_surge"]), recover(["demand_surge"])]);
  expect(a.session.state).toEqual(b.session.state);
});
