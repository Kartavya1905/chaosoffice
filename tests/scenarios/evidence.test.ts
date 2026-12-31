import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { replayRun } from "@/lib/benchmarks/replay";
import json from "@/data/benchmark.json";
import type { BenchmarkReport } from "@/lib/benchmarks/types";

const report = json as unknown as BenchmarkReport;

const EVIDENCE = "docs/evidence/runs";
const load = (name: string) => JSON.parse(readFileSync(`${EVIDENCE}/${name}`, "utf8"));

describe("published benchmark evidence", () => {
  it.each(readdirSync(EVIDENCE).filter((name) => name.endsWith(".json")))("%s replays to its recorded verdict", async (file) => {
    expect((await replayRun(load(file))).problems).toEqual([]);
  });

  it("matches the table shown in the app", () => {
    for (const r of report.results) {
      const run = load(`${r.scenario}-${r.strategy}-${r.trial}.json`);
      expect(run.outcome).toBe(r.outcome);
      expect(run.metrics).toEqual(r.metrics);
    }
  });

  it("notices a tampered recording", async () => {
    const run = load("../superseded/supplier_cancellation-team-local-model.json");
    expect((await replayRun({ ...run, outcome: "recovered" })).problems).not.toEqual([]);
  });
});
