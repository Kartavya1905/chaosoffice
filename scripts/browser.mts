import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const CODES: Record<string, number> = { Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };

/** Drives a headless Edge or Chrome directly, so no browser library is needed. */
export async function openBrowser(port = 9333, flags: string[] = []) {
  const program = process.env.BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
  const profile = mkdtempSync(path.join(os.tmpdir(), "chaosoffice-shots-"));
  const child = spawn(program, [
    "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    "--no-first-run", "--hide-scrollbars", ...flags, "about:blank",
  ]);
  let target: { webSocketDebuggerUrl: string } | undefined;
  for (let i = 0; i < 60 && !target; i += 1) {
    await pause(250);
    const list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => []);
    target = list.find((t: { type: string }) => t.type === "page");
  }
  if (!target) {
    child.kill();
    throw new Error("The browser did not start");
  }
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve) => socket.addEventListener("open", resolve, { once: true }));

  /** Uncaught errors and console errors on the page. */
  const errors: string[] = [];
  const waiting = new Map<number, { resolve: (value: never) => void; reject: (error: Error) => void }>();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error")
      errors.push(message.params.args.map((a: { value?: unknown; description?: string }) => a.value ?? a.description).join(" "));
    if (message.method === "Log.entryAdded" && message.params.entry.level === "error") errors.push(message.params.entry.text);
    const call = waiting.get(message.id);
    if (!call) return;
    waiting.delete(message.id);
    if (message.error) call.reject(new Error(message.error.message));
    else call.resolve(message.result as never);
  });
  let id = 0;
  const send = (method: string, params: object = {}) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    new Promise<any>((resolve, reject) => {
      waiting.set((id += 1), { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  await Promise.all([send("Runtime.enable"), send("Log.enable"), send("Page.enable")]);

  const evaluate = async (expression: string) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
  const until = async (expression: string, what: string, ms = 30_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await pause(200)) if (await evaluate(expression)) return;
    throw new Error(`Never happened: ${what}. The page shows: ${await evaluate("document.body.innerText.slice(0, 200)")}. Errors: ${errors.slice(-3).join("; ")}`);
  };
  return {
    send,
    evaluate,
    until,
    errors,
    size: (width: number, height: number, scale = 1) =>
      send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: width < 500 }),
    /** Clicks a button by its visible or accessible name. */
    press: async (name: string) => {
      const found = await evaluate(`(() => {
        const wanted = ${JSON.stringify(name)};
        const button = [...document.querySelectorAll("button, [role=button]")].find((b) => (b.getAttribute("aria-label") ?? b.textContent).trim().startsWith(wanted));
        button?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
        return !!button;
      })()`);
      if (!found) throw new Error(`No button called "${name}"`);
    },
    key: async (code: string, key: string, ms = 60) => {
      await send("Input.dispatchKeyEvent", { type: "keyDown", code, key, windowsVirtualKeyCode: CODES[key] ?? key.toUpperCase().charCodeAt(0) });
      await pause(ms);
      await send("Input.dispatchKeyEvent", { type: "keyUp", code, key, windowsVirtualKeyCode: CODES[key] ?? key.toUpperCase().charCodeAt(0) });
    },
    picture: async () => Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"),
    close: async () => {
      await send("Browser.close").catch(() => {});
      child.kill();
    },
  };
}
