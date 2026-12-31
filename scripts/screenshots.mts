/**
 * Takes the submission screenshots from a running copy of the app.
 *
 *   npm run screenshots -- http://localhost:3800
 */
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const base = process.argv[2] ?? "http://localhost:3800";
const browser = process.env.BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PORT = 9333;
const recording = `${base}/?recording=supplier_cancellation-team-1`;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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
  { name: "start", url: base, width: 1440, height: 960, until: "Break the business" },
  { name: "agents-at-work", url: recording, width: 1440, height: 960, until: "approved" },
  { name: "verdict", url: recording, width: 1440, height: 960, until: "Recorded benchmark run", scrollTo: "#result" },
  { name: "benchmark", url: base, width: 1440, height: 1200, until: "How the three approaches compare", scrollTo: "#benchmark" },
  { name: "phone", url: recording, width: 390, height: 844, until: "approved", scrollTo: "#office" },
];

const profile = mkdtempSync(path.join(os.tmpdir(), "chaosoffice-shots-"));
const child = spawn(browser, [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  "--no-first-run", "--hide-scrollbars", "about:blank",
]);

try {
  let target: { webSocketDebuggerUrl: string } | undefined;
  for (let i = 0; i < 40 && !target; i += 1) {
    await pause(250);
    const list = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).catch(() => []);
    target = list.find((t: { type: string }) => t.type === "page");
  }
  if (!target) throw new Error("The browser did not start");
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve) => socket.addEventListener("open", resolve, { once: true }));

  let id = 0;
  const send = (method: string, params: object = {}) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    new Promise<any>((resolve, reject) => {
      const mine = (id += 1);
      const listen = (event: MessageEvent) => {
        const message = JSON.parse(event.data);
        if (message.id !== mine) return;
        socket.removeEventListener("message", listen);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      };
      socket.addEventListener("message", listen);
      socket.send(JSON.stringify({ id: mine, method, params }));
    });
  const evaluate = async (expression: string) =>
    (await send("Runtime.evaluate", { expression, returnByValue: true })).result.value;

  for (const shot of SHOTS) {
    const { width, height } = shot;
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1.5, mobile: width < 500 });
    await send("Page.navigate", { url: shot.url });
    const ready = `document.readyState === "complete" && document.body.innerText.toLowerCase().includes(${JSON.stringify(shot.until.toLowerCase())})` +
      (shot.scrollTo ? ` && !!document.querySelector(${JSON.stringify(shot.scrollTo)})` : "");
    let ok = false;
    for (let i = 0; i < 120 && !ok; i += 1) {
      await pause(250);
      ok = await evaluate(ready);
    }
    if (!ok) throw new Error(`${shot.name}: "${shot.until}" never appeared`);
    if (shot.scrollTo) await evaluate(`document.querySelector(${JSON.stringify(shot.scrollTo)}).scrollIntoView({ behavior: "instant" }); scrollBy({ top: -24, behavior: "instant" })`);
    await pause(700);
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(`docs/submission/images/${shot.name}.png`, Buffer.from(data, "base64"));
    console.log(`${shot.name}.png, page wider than screen: ${await evaluate("document.documentElement.scrollWidth > innerWidth")}`);
  }
  await send("Browser.close").catch(() => {});
} finally {
  child.kill();
}
process.exit(0);
