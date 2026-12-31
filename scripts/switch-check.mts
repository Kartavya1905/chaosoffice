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
  /** A real mouse click, which React treats as urgent, unlike a scripted one. */
  const click = async (words: string) => {
    const at = await page.evaluate(`(() => {
      const button = [...document.querySelectorAll("button")].find((b) => b.checkVisibility() && (b.getAttribute("aria-label") ?? b.textContent).includes(${JSON.stringify(words)}));
      const box = button?.getBoundingClientRect();
      return box && [box.x + box.width / 2, box.y + box.height / 2];
    })()`);
    if (!at) throw new Error(`No button called "${words}"`);
    for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
  };
  const dashboard = () => page.until(`!!document.querySelector("#records")`, "the dashboard");
  // Different waits, so switches also land in the middle of glides and of a render.
  const waits = [30, 400, 90, 1300, 0, 700];
  const wait = () => pause(waits[(switches += 1) % waits.length]);
  for (let i = 0; i < rounds; i += 1) {
    // Every other round happens while the fixed rules repair a crisis, so events arrive during the switches.
    if (i % 2) {
      await click("Cause a crisis");
      await pause(250);
      await page.evaluate(`document.querySelectorAll("dialog input[name=strategy]")[2].click()`);
      await page.press("Break the business");
      await page.until(`document.body.innerText.includes("Skip ahead")`, "the run");
    }
    await click("Overview");
    await wait();
    await click("Walk");
    await wait();
    await page.key("KeyO", "o");
    await wait();
    await click("Dashboard");
    await dashboard();
    await wait();
    await click("Overview");
    await page.until(READY, "the overview");
    await pause(1500);
    await wait();
    // Visiting a department from its label.
    await click("Finance");
    await wait();
    await page.key("KeyO", "o");
    await wait();
    await page.key("KeyC", "c");
    await dashboard();
    await wait();
    await click("Walk");
    await page.until(READY, "the office again");
    await wait();
    if (i % 2) {
      await page.until(`document.body.innerText.includes("Cause a crisis")`, "the run to end", 60_000).catch(() => {});
    }
  }
  await pause(500);
} finally {
  await page.close();
}
console.log(`${switches} switches, ${page.errors.length} errors`);
for (const error of new Set(page.errors)) console.log(error.slice(0, 600));
process.exit(page.errors.length ? 1 : 0);
