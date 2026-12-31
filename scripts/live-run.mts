/** Starts one real AI team run from the 3D office and photographs it. Uses AI quota: npx tsx scripts/live-run.mts <url> <folder> */
import { writeFileSync } from "node:fs";
import { openBrowser, pause } from "./browser.mjs";

const [base = "http://localhost:3800", folder = "."] = process.argv.slice(2);
const page = await openBrowser(9600);
try {
  await page.size(1600, 900);
  await page.send("Page.navigate", { url: `${base}/?view=office` });
  await page.until(`!!document.querySelector("[data-ready=true]")`, "the office");
  await pause(1500);
  await page.press("Cause a crisis");
  await pause(300);
  await page.press("Break the business");
  await page.until(`document.body.innerText.includes("Skip ahead")`, "the run");
  await page.press("Follow the work");
  const started = Date.now();
  for (let i = 1; Date.now() - started < 240_000; i += 1) {
    await pause(5000);
    if (i <= 14) writeFileSync(`${folder}/live-${i}.png`, await page.picture());
    if (await page.evaluate(`document.body.innerText.includes("See the result")`)) break;
  }
  await page.press("See the result");
  await pause(500);
  writeFileSync(`${folder}/live-result.png`, await page.picture());
  console.log(await page.evaluate(`document.querySelector("dialog[open]").innerText`));
  console.log(await page.evaluate("location.href"), "seconds", Math.round((Date.now() - started) / 1000), "errors", JSON.stringify(page.errors));
} finally {
  await page.close();
}
process.exit(0);
