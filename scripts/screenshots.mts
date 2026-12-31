/**
 * Takes the dashboard screenshots from a running copy of the app.
 *
 *   npm run screenshots -- http://localhost:3800
 */
import { writeFileSync } from "node:fs";
import { openBrowser, pause } from "./browser.mjs";

const base = process.argv[2] ?? "http://localhost:3800";
const recording = `${base}/?view=classic&recording=supplier_cancellation-team-1`;

interface Shot {
  name: string;
  url: string;
  width: number;
  height: number;
  /** Wait until the page contains this text. */
  until: string;
  /** Element to bring to the top of the picture. */
  scrollTo?: string;
}

const SHOTS: Shot[] = [
  { name: "start", url: `${base}/?view=classic`, width: 1440, height: 960, until: "Break the business" },
  { name: "agents-at-work", url: recording, width: 1440, height: 960, until: "approved" },
  { name: "verdict", url: recording, width: 1440, height: 960, until: "Recorded benchmark run", scrollTo: "#result" },
  { name: "benchmark", url: `${base}/?view=classic`, width: 1440, height: 1200, until: "How the three approaches compare", scrollTo: "#benchmark" },
  { name: "phone", url: recording, width: 390, height: 844, until: "approved", scrollTo: "#office" },
];

const page = await openBrowser();
try {
  for (const shot of SHOTS) {
    await page.size(shot.width, shot.height, 1.5);
    await page.send("Page.navigate", { url: shot.url });
    const seen = `document.readyState === "complete" && document.body.innerText.toLowerCase().includes(${JSON.stringify(shot.until.toLowerCase())})`;
    await page.until(shot.scrollTo ? `${seen} && !!document.querySelector(${JSON.stringify(shot.scrollTo)})` : seen, `${shot.name} showing "${shot.until}"`);
    if (shot.scrollTo) await page.evaluate(`document.querySelector(${JSON.stringify(shot.scrollTo)}).scrollIntoView({ behavior: "instant" }); scrollBy({ top: -24, behavior: "instant" })`);
    await pause(700);
    writeFileSync(`docs/submission/images/${shot.name}.png`, await page.picture());
    console.log(`${shot.name}.png, page wider than screen: ${await page.evaluate("document.documentElement.scrollWidth > innerWidth")}`);
  }
} finally {
  await page.close();
}
process.exit(0);
