/**
 * Replays the saved benchmark runs and confirms their recorded verdicts.
 *
 *   npm run replay             check every saved run
 *   npm run replay -- --save   also store them locally, to open in the app
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { replayRun } from "@/lib/benchmarks/replay";
import type { RunRecord } from "@/types/domain";

const EVIDENCE = "docs/evidence/runs";
const save = process.argv.includes("--save");
if (save) mkdirSync(".data/sessions", { recursive: true });

for (const file of readdirSync(EVIDENCE).filter((name) => name.endsWith(".json")).sort()) {
  const run: RunRecord = JSON.parse(readFileSync(`${EVIDENCE}/${file}`, "utf8"));
  const { session, problems } = await replayRun(run);
  if (problems.length) process.exitCode = 1;
  if (save) writeFileSync(`.data/sessions/${session.id}.json`, JSON.stringify(session));
  console.log(`${file}: ${problems.length ? problems.join("; ") : `matches (${run.outcome})`}${save ? `  /?session=${session.id}` : ""}`);
}
