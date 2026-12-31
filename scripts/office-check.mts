/**
 * Checks the 3D office in a real browser: moving, collisions, panels, one run
 * shared by every view, and what happens without 3D graphics.
 *
 *   npx tsx scripts/office-check.mts http://localhost:3800
 *
 * Runs use the fixed rules, so no AI quota is spent.
 */
import { openBrowser, pause } from "./browser.mjs";

const base = process.argv[2] ?? "http://localhost:3800";
let failed = 0;
const check = (name: string, ok: unknown, detail: unknown = "") => {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok || detail === "" ? "" : `: ${JSON.stringify(detail)}`}`);
};
const settings = (extra = {}) => ({
  source: `localStorage.setItem("chaosoffice-settings", JSON.stringify(${JSON.stringify({ quality: "low", reducedMotion: true, ...extra })}));
    window.__runs = 0; const real = window.fetch; window.fetch = (...a) => { if (String(a[0]).endsWith("/api/runs")) window.__runs += 1; return real(...a); };`,
});
const READY = `!!document.querySelector("[data-ready=true]")`;
/** The map's marker is the visitor's real position. */
const WHERE = `(() => { const t = [...document.querySelectorAll("svg g[transform]")].at(-1)?.getAttribute("transform") ?? ""; return t.match(/-?[\\d.]+/g)?.map(Number); })()`;
const TEXT = "document.body.innerText";

async function office() {
  const page = await openBrowser(9400);
  try {
    await page.size(1366, 768);
    await page.send("Page.addScriptToEvaluateOnNewDocument", settings());
    await page.send("Page.navigate", { url: base });
    await page.until(READY, "the scene behind the welcome screen");
    check("the welcome screen offers a live run, a recording and all three views", await page.evaluate(`["Start a live AI experiment","Watch a recorded AI recovery","Walk into the office","Open the dashboard","See it from above"].every((t) => ${TEXT}.includes(t))`));
    await page.press("Walk into the office");
    await pause(800);
    check("the address remembers the view", await page.evaluate(`location.search`) === "?view=office");

    const a = await page.evaluate(WHERE);
    await page.key("KeyW", "w", 900);
    const b = await page.evaluate(WHERE);
    check("W walks forward", b[1] < a[1] - 1, [a, b]);
    await page.key("KeyS", "s", 2500);
    const c = await page.evaluate(WHERE);
    check("the front wall stops the visitor", c[1] > 10 && c[1] < 11, c);
    await page.key("ArrowLeft", "ArrowLeft", 500);
    const d = await page.evaluate(WHERE);
    check("the arrow keys turn", Math.abs(d[2] - c[2]) > 20, [c, d]);
    await page.key("KeyR", "r");
    await pause(300);
    const home = await page.evaluate(WHERE);
    check("R returns to the entrance", Math.abs(home[0] - a[0]) < 0.05 && Math.abs(home[1] - a[1]) < 0.05, home);

    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: 700, y: 300, button: "left", clickCount: 1 });
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 500, y: 300, button: "left", buttons: 1 });
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 500, y: 300, button: "left" });
    await pause(200);
    check("dragging looks around", Math.abs((await page.evaluate(WHERE))[2] - home[2]) > 10);

    await page.key("KeyM", "m");
    await pause(200);
    check("M opens the map", await page.evaluate(`document.querySelector("dialog[open]")?.getAttribute("aria-label")`) === "Map and directory");
    await page.key("Escape", "Escape");
    await pause(200);
    check("Escape closes a panel", await page.evaluate(`!document.querySelector("dialog[open]")`));

    for (const name of ["Inventory", "Procurement", "Finance", "Operations", "Verification"]) {
      await page.press("Map and directory");
      await pause(100);
      await page.press(`Go to ${name}`);
      await pause(500);
      await page.key("KeyE", "e");
      await pause(200);
      check(`E inspects ${name}`, await page.evaluate(`document.querySelector("dialog[open]")?.getAttribute("aria-label")`) === `${name} Agent`);
      await page.press("Close");
    }

    await page.press("Cause a crisis");
    await pause(200);
    check("focus moves into the panel", await page.evaluate(`!!document.activeElement.closest("dialog")`));
    await page.evaluate(`document.querySelectorAll("dialog input[name=strategy]")[2].click()`);
    await page.press("Break the business");
    await page.until(`${TEXT}.includes("Skip ahead")`, "the run to start");
    await pause(1200);
    const session = await page.evaluate(`new URLSearchParams(location.search).get("session")`);
    check("a run started from the 3D office", !!session);
    for (const view of ["Overview", "Dashboard", "Walk", "Dashboard", "Overview"]) {
      await page.press(view);
      await pause(700);
    }
    check("switching views sends no second run", await page.evaluate("window.__runs") === 1);
    check("the same run is still shown", await page.evaluate(`new URLSearchParams(location.search).get("session")`) === session);
    await page.press("Dashboard");
    await pause(300);
    check("the dashboard still has its office, log, records and benchmark", await page.evaluate(`["#office","#feed","#records","#benchmark"].every((s) => document.querySelector(s))`));
    await page.until(`!!document.querySelector("#result")`, "the result", 60_000);
    const verdict = await page.evaluate(`document.querySelector("#result").textContent`);
    await page.press("Walk");
    await page.until(READY, "the office again");
    await pause(400);
    check("the office shows the same verdict", await page.evaluate(`${TEXT}.includes(${JSON.stringify(verdict)})`), verdict);
    await page.press("See the result");
    await pause(200);
    check("the result opens in the office", await page.evaluate(`document.querySelector("dialog[open]").innerText.includes("Independent checks")`));
    await page.press("Close");

    await page.send("Page.navigate", { url: `${base}/?session=${session}` });
    await page.until(`!!document.querySelector("#result")`, "a shared link");
    check("old shared links still open the dashboard with the result", await page.evaluate(`document.querySelector("#result").textContent`) === verdict);
    await page.send("Page.navigate", { url: `${base}/?recording=supplier_cancellation-team-1` });
    await page.until(`${TEXT}.includes("Recorded benchmark run")`, "a recording link");
    check("recording links still work", true);

    // Leaving and entering the 3D view must not pile up memory or contexts.
    await page.send("Page.navigate", { url: `${base}/?view=office` });
    for (let i = 0; i < 6; i += 1) {
      await page.until(READY, "the office");
      await page.press("Dashboard");
      await pause(150);
      await page.press("Walk");
    }
    await page.until(READY, "the office after switching");
    check("six round trips leave one canvas and no fallback", await page.evaluate(`document.querySelectorAll("canvas").length === 1 && !${TEXT}.includes("stopped working")`));
    check("no browser errors", page.errors.length === 0, page.errors.slice(0, 3));
  } finally {
    await page.close();
  }
}

async function without3d() {
  const page = await openBrowser(9401, ["--disable-gpu", "--disable-3d-apis"]);
  try {
    await page.size(1366, 768);
    await page.send("Page.navigate", { url: base });
    await page.until(`${TEXT}.includes("Open the dashboard")`, "the welcome screen");
    await page.until(`!${TEXT}.includes("Walk into the office")`, "the page to notice there is no 3D").catch(() => {});
    check("without 3D graphics only the dashboard is offered", await page.evaluate(`!${TEXT}.includes("Walk into the office") && !document.querySelector("canvas")`));
    await page.send("Page.navigate", { url: `${base}/?view=office` });
    await page.until(`!!document.querySelector("#records")`, "the dashboard fallback");
    check("a link to the 3D office falls back to the dashboard and says why", await page.evaluate(`${TEXT}.includes("cannot show 3D graphics")`));
    check("no crash without 3D graphics", !page.errors.some((e) => /Uncaught|failed/i.test(e)), page.errors.slice(0, 3));
  } finally {
    await page.close();
  }
}

async function phone() {
  const page = await openBrowser(9402);
  try {
    await page.size(390, 844, 2);
    await page.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await page.send("Page.addScriptToEvaluateOnNewDocument", settings());
    await page.send("Page.navigate", { url: base });
    await page.until(`${TEXT}.includes("works best on a computer")`, "the phone welcome screen");
    check("phones are not made to download the 3D office", await page.evaluate(`!document.querySelector("canvas")`));
    await page.press("Walk in 3D");
    await page.until(READY, "the office on a phone");
    await pause(500);
    check("the page fits the phone", await page.evaluate("document.documentElement.scrollWidth <= innerWidth"));
    check("a thumb pad is there", await page.evaluate(`getComputedStyle(document.querySelector(".pointer-coarse\\\\:flex")).display === "flex"`));
    if (process.argv[3]) (await import("node:fs")).writeFileSync(`${process.argv[3]}/phone-office.png`, await page.picture());
    check("no errors on a phone", page.errors.length === 0, page.errors.slice(0, 3));
  } finally {
    await page.close();
  }
}

for (const result of await Promise.allSettled([office(), without3d(), phone()]))
  if (result.status === "rejected") check("finished", false, String(result.reason));
console.log(failed ? `${failed} failed` : "All checks passed");
process.exit(failed ? 1 : 0);
