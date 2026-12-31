/**
 * Switches between Walk, Overview and Dashboard many times and fails on any
 * browser or React error. Run it against `npm run dev`: React only reports
 * lifecycle mistakes in development.
 *
 *   npx tsx scripts/switch-check.mts http://localhost:3800 [rounds]
 */
import { openBrowser, pause } from "./browser.mjs";

const base = process.argv[2] ?? "http://localhost:3800";
const rounds = Number(process.argv[3] ?? 10);
const READY = `!!document.querySelector("[data-ready=true]")`;
const page = await openBrowser(9410);
let switches = 0;
try {
  await page.size(1366, 768);
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem("chaosoffice-settings", '{"quality":"low"}')` });
  await page.send("Page.navigate", { url: `${base}/?view=office` });
  await page.until(READY, "the office", 60_000);
  // Different waits, so switches also land in the middle of glides and of a render.
  const waits = [30, 400, 90, 1300, 0, 700];
  for (let i = 0; i < rounds; i += 1)
    for (const view of ["Overview", "Walk", "Overview", "Dashboard", "Walk"]) {
      await page.press(view);
      switches += 1;
      if (view === "Dashboard") await page.until(`!!document.querySelector("#records")`, "the dashboard");
      await pause(waits[switches % waits.length]);
      if (view === "Walk") await page.until(READY, "the office again");
    }
  await pause(500);
} finally {
  await page.close();
}
console.log(`${switches} switches, ${page.errors.length} errors`);
for (const error of new Set(page.errors)) console.log(error.slice(0, 600));
process.exit(page.errors.length ? 1 : 0);
