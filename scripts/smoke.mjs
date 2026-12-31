/** Checks a running deployment from outside: node scripts/smoke.mjs <url> [team] */
const base = (process.argv[2] ?? "http://localhost:3800").replace(/\/$/, "");
const strategy = process.argv[3] ?? "rules";
const kinds = ["supplier_cancellation", "demand_surge", "inventory_shortage", "budget_cut", "api_timeout", "duplicate_transaction"];
let failures = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `: ${detail}` : ""}`);
};
const start = (body, options = {}) =>
  fetch(`${base}/api/runs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), ...options });
const lines = (text) => text.trim().split("\n").map((line) => JSON.parse(line));

const page = await fetch(base);
const html = await page.text();
check("page loads", page.ok && html.includes("Break the business"));
for (const header of ["content-security-policy", "x-content-type-options", "referrer-policy"])
  check(`header ${header}`, page.headers.has(header));

const health = await (await fetch(`${base}/api/health`)).json();
check("health", health.status === "ok", `model ${health.model}, storage ${health.storage}`);

const selected = strategy === "rules" ? kinds : kinds.slice(0, 1);
const ids = await Promise.all(
  selected.map(async (kind) => {
    const messages = lines(await (await start({ strategy, disruptions: [kind] })).text());
    const events = messages.flatMap((m) => (m.kind === "event" ? [m.event] : []));
    const end = events.at(-1);
    check(`${kind} finishes`, end?.type === "run_finished" && messages.at(-1).kind === "done", `${end?.outcome}, ${end?.metrics?.ordersRecovered}/${end?.metrics?.ordersTotal} orders`);
    check(`${kind} breaks no rule`, end?.metrics?.constraintViolations === 0);
    if (strategy !== "rules") check("model did the work", !events.some((e) => e.type === "fallback"), `${end?.metrics?.modelCalls} model calls`);
    const id = messages[0].session.id;
    const saved = await fetch(`${base}/api/sessions/${id}`);
    const session = saved.ok ? await saved.json() : null;
    check(`${kind} was saved`, session?.runs[0]?.events.length === events.length);
    return id;
  }),
);
check("sessions are separate", new Set(ids).size === ids.length);

if (strategy === "rules") {
  // Leave early, then confirm the run still finished and was saved.
  const abort = new AbortController();
  const response = await start({ strategy, disruptions: ["api_timeout"] }, { signal: abort.signal });
  const reader = response.body.getReader();
  const first = new TextDecoder().decode((await reader.read()).value);
  abort.abort();
  await reader.cancel().catch(() => {});
  const id = JSON.parse(first.split("\n")[0]).session.id;
  await new Promise((resolve) => setTimeout(resolve, 5000));
  const left = await (await fetch(`${base}/api/sessions/${id}`)).json();
  check("a run survives the visitor leaving", left.runs?.[0]?.status === "finished");
}
check("bad input is refused", (await start({ strategy: "rules", disruptions: ["x"] })).status === 400);
check("unknown session is 404", (await fetch(`${base}/api/sessions/nope`)).status === 404);
console.log(failures ? `${failures} failed` : "All checks passed");
process.exitCode = failures ? 1 : 0;
