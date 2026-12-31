/**
 * Walks through the 3D office the way a visitor does and takes pictures.
 *
 *   npx tsx scripts/tour.mts http://localhost:3800 out-folder [quality] [stop,stop]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { openBrowser, pause } from "./browser.mjs";

const [base = "http://localhost:3800", folder = "docs/submission/images", quality = "high", only] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const wanted = (name: string) => !only || only.split(",").includes(name);
const page = await openBrowser(9334 + Math.floor(Math.random() * 500));
const save = async (name: string) => {
  writeFileSync(`${folder}/${name}.png`, await page.picture());
  console.log(name);
};
const visit = async (place: string) => {
  await page.press("Map and directory");
  await pause(150);
  await page.press(place);
  await pause(1700);
};

try {
  await page.size(1600, 900);
  await page.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `localStorage.setItem("chaosoffice-settings", ${JSON.stringify(JSON.stringify({ quality, showFps: false }))})`,
  });
  if (wanted("welcome")) {
    await page.send("Page.navigate", { url: base });
    await page.until(`!!document.querySelector("[data-ready=true]")`, "the welcome screen");
    await pause(3500);
    await save("welcome");
  }
  await page.send("Page.navigate", { url: `${base}/?view=office` });
  await page.until(`!!document.querySelector("[data-ready=true]")`, "the 3D office");
  await pause(3500);
  if (wanted("entrance")) await save("entrance");
  if (wanted("cover")) {
    await page.evaluate(`document.querySelectorAll("[data-ready] > .pointer-events-none").forEach((e) => (e.style.visibility = "hidden"))`);
    await save("cover-source");
    await page.evaluate(`document.querySelectorAll("[data-ready] > .pointer-events-none").forEach((e) => (e.style.visibility = ""))`);
  }
  if (wanted("corridor")) {
    await page.key("KeyW", "w", 2300);
    await pause(400);
    await save("corridor");
  }
  for (const [name, place] of [
    ["inventory", "Go to Inventory"], ["procurement", "Go to Procurement"], ["finance", "Go to Finance"],
    ["operations", "Go to Operations"], ["verification", "Go to Verification"], ["meeting", "Go to the meeting"],
    ["wall", "Go to the operations wall"], ["manager", "Go to the manager"],
  ] as const) {
    if (!wanted(name)) continue;
    await visit(place);
    await save(name);
  }
  if (wanted("manager-panel")) {
    await page.press("Cause a crisis");
    await pause(500);
    await save("manager-panel");
    await page.press("Close");
  }
  if (wanted("run")) {
    await visit("Go to the manager");
    await page.press("Cause a crisis");
    await pause(300);
    await page.press("Watch a recorded AI team run");
    await page.until(`document.body.innerText.includes("Skip ahead")`, "the run");
    await page.press("Follow the work");
    for (let i = 1; i <= 5; i += 1) {
      await pause(2200);
      await save(`run-${i}`);
    }
    await page.press("Overview");
    for (let i = 1; i <= 4; i += 1) {
      await pause(1500);
      await save(`run-overview-${i}`);
    }
    if (await page.evaluate(`document.body.innerText.includes("Skip ahead")`)) await page.press("Skip ahead");
    await page.press("Walk");
    await visit("Go to the operations wall");
    await save("recovered");
    await visit("Go to Verification");
    await save("verified");
    await page.key("KeyE", "e");
    await pause(500);
    await save("verified-panel");
    await page.press("Close");
  }
  if (wanted("overview")) {
    await page.press("Overview");
    await pause(2000);
    await save("overview");
  }
  console.log("errors:", JSON.stringify(page.errors.slice(0, 6)));
  console.log("fps shown:", await page.evaluate(`document.body.innerText.match(/\\d+ fps/)?.[0]`));
} finally {
  await page.close();
}
process.exit(0);
