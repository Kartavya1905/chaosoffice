/** Measures the frame rate of the 3D office here, at each quality level: npx tsx scripts/frame-rate.mts http://localhost:3800 [browser flags] */
import { openBrowser, pause } from "./browser.mjs";

const [base = "http://localhost:3800", ...flags] = process.argv.slice(2);
const page = await openBrowser(9500, flags);
await page.size(1920, 1080);
try {
  for (const quality of ["low", "medium", "high"]) {
    const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `localStorage.setItem("chaosoffice-settings", ${JSON.stringify(JSON.stringify({ quality }))})`,
    });
    await page.send("Page.navigate", { url: `${base}/?view=office` });
    await page.until(`!!document.querySelector("[data-ready=true]")`, "the office");
    await pause(3000);
    const measure = () =>
      page.evaluate(`new Promise((done) => { const t = []; const f = (n) => { t.push(n); if (n - t[0] < 4000) requestAnimationFrame(f); else { const d = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b); done({ fps: Math.round((t.length - 1) * 1000 / (n - t[0])), slowest1percent: Math.round(1000 / d[Math.floor(d.length * 0.99)]) }); } }; requestAnimationFrame(f); })`);
    if (quality === "low")
      console.log(await page.evaluate(`(() => { const g = document.createElement("canvas").getContext("webgl2", { powerPreference: "high-performance" }); return g.getParameter(g.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL); })()`));
    console.log(quality, "entrance", JSON.stringify(await measure()));
    await page.key("KeyW", "w", 2400);
    console.log(quality, "corridor", JSON.stringify(await measure()));
    await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  }
} finally {
  await page.close();
}
process.exit(0);
