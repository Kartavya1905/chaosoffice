# Devpost submission text

Paste each section into the matching Devpost field. Items in **[brackets]** need a real value first.

## Project name

ChaosOffice

## Tagline

Break the business. Watch AI rebuild it.

## Links

- Live app: https://chaosoffice.vercel.app
- Source code: https://github.com/Kartavya1905/chaosoffice
- Video: **[video URL, after approval]**

## Inspiration

Companies are starting to let AI agents buy, pay and ship. Demos show those agents on a good day. We wanted to see a bad one: a supplier disappears, the budget is cut, a customer is charged twice. Do the agents notice? Do they overspend? Do they claim success when orders are still missing?

Engineers test servers by breaking them on purpose. ChaosOffice does the same to an AI workforce.

## What it does

You run a small simulated shop with eight orders waiting. Pick a disruption, stack several, or describe one in your own words. Then choose who repairs it: a team of five AI agents, one AI agent with every permission, or fixed rules with no AI.

You are the office manager in a 3D office you can walk through. Press the red button, then visit any of the five agents at their desks: their screens show the live records, they type when they use a tool, and messages travel between desks when they hand work over. You can also watch from above or use a plain dashboard; all three show the same run. A label always says whether you are watching live AI, a recording, fixed rules or a fallback. Every decision, tool call, refusal and retry is listed. At the end, code recomputes the books and gives a verdict: recovered, partly recovered or not recovered. A failed recovery is shown as failed.

## How we built it

- **Agents:** Inventory, Procurement, Finance, Operations and Verification. Each has its own role, view of the shop and permitted tools, and returns a structured decision.
- **Orchestrator:** picks the next agent from what is blocking the shop now, so the order changes with the incident. Turns, time, calls, tokens and corrections are capped.
- **Tool layer:** 15 validated tools are the only way to change anything. Each call works on a copy, five bookkeeping rules are recomputed, and only a valid copy is kept.
- **3D office:** built with Three.js and React Three Fiber. Every model and texture is made by code, so there are no downloads or borrowed assets. It reads the same event stream as the dashboard and never calls the AI itself.
- **Verification:** seven checks computed from primary records. It never reads what an agent claimed.
- **Stack:** Next.js, React, TypeScript, Tailwind CSS and Zod. The model client works with Gemini or a local Ollama model.

## Error handling

Timed-out tools are retried twice. Repeating a payment never charges twice. Malformed model output is sent back with a correction. If an AI model is overloaded, the next one takes that decision, and a model that keeps failing is rested instead of being asked again and again. If none answers in time, fixed rules can finish the job, and the run says so. We tested a complete AI outage in a controlled local test with a fake AI server; it was not an outage observed in production. Fixed rules took over within seconds, nothing was paid twice, and no later step was passed off as AI. If a visitor leaves, the run still finishes and is saved.

## Challenges we ran into

- **Agents that waited for nothing.** In one live run Operations stood by for a delivery, not knowing that receiving it is what moves time forward. The run stopped at four of eight orders. We clarified the instructions and gave agents a second try.
- **A baseline that was too weak.** Our first single agent saw less of the work than the team did, so we gave it the same list and the same patience. The replaced runs are kept in the repository.
- **Free AI capacity.** The larger free models often stalled. The app now switches to another model, and every decision names the model that made it.
- **React inside React.** Labels in the 3D view were small React apps of their own, and switching views tore them down in the middle of a render. Our first automated check missed it, because scripted clicks do not behave like real ones. With real mouse and keyboard input it failed 15 times in 27 switches, and we rebuilt the labels.
- **A 3D office that tells the truth.** It would have been easy to animate busy-looking robots. Ours only act on recorded events, so a quiet agent looks quiet and a refused purchase looks like a problem.

## Accomplishments that we're proud of

- No agent can propose, approve and pay for a purchase alone.
- An agent cannot talk its way to a pass.
- All three approaches use the same initial scenarios, tool layer and verification rules, with the limitations disclosed.

## What we learned

We measured all three approaches on the live app, once per disruption:

| | Fixed rules | One AI agent | AI team |
|---|---|---|---|
| Fully recovered | 5 of 6 | 6 of 6 | 5 of 6 |
| Orders delivered | 50 of 51 | 51 of 51 | 50 of 51 |
| Bookkeeping rules broken | 0 | 0 | 0 |

Bookkeeping rules protect the money and stock records. A lost order does not break one; it fails the business goal, so the run is marked partly recovered.

- **Better facts beat more agents.** Our first benchmark was worse: 4 of 6 for one agent, 3 of 6 for the team. The recordings showed agents buying stock too late, because nobody had told them when it was needed. We gave both the same missing facts, changed no rule or check, and measured everything again.
- **Separate roles cut wasted attempts.** The single agent had 14 tool calls refused or failed; the team had 1. The books stayed correct in every run.
- **Facts again.** After this benchmark the team still sometimes bought from a supplier that was too slow. We now show agents who delivers in time, and show Finance which orders a late purchase would lose. In seven exploratory live experiments the team then recovered fully six times, and once saved 7 of 8 orders, the most its budget allowed. That is not a general reliability guarantee. The table above was measured before this change.
- One run per case is a small sample, so we do not claim that one approach is better.

Finding this out before giving agents real authority is what ChaosOffice is for.

## What's next

Let teams describe their own business and tools, so they can break a copy of it before giving agents authority over the real one.

## Built with

nextjs, react, typescript, threejs, react-three-fiber, tailwindcss, zod, gemini, ollama, vercel, vitest

## Credits and AI disclosure

Third-party components: Next.js, React, Three.js, React Three Fiber, Drei, Postprocessing, N8AO, Tailwind CSS, Zod, Lucide icons, the Vercel Blob client, the Geist typeface, Vitest and tsx. The live app and benchmark use Google Gemini Flash-Lite models on the free tier. Qwen2.5 7B, run with Ollama, was used during development. The code, prompts, illustrations and 3D models were made for this hackathon with AI coding assistance from Claude Code. All shop data is simulated.

## Images

- Cover: `images/cover.png` (3:2)
- Logo: `images/logo.png`
- Gallery, 3D office: `images/office-entrance.jpg`, `office-corridor.jpg`, `office-overview.jpg`, `office-inventory.jpg`, `office-procurement.jpg`, `office-finance.jpg`, `office-operations.jpg`, `office-verification.jpg`, `office-manager.jpg`, `office-crisis.jpg`, `office-working.jpg`, `office-message.jpg`, `office-recovered.jpg`, `office-result.jpg`
- Gallery, dashboard: `images/start.png`, `images/agents-at-work.png`, `images/verdict.png`, `images/benchmark.png`, `images/phone.png`. The agent pictures show a recorded AI run, as the banner says
- Video thumbnail: `images/thumbnail.png` (16:9)
