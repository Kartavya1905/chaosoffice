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

An illustrated office shows who is working. A live feed shows each decision, tool call, refusal and retry. At the end, code recomputes the books and gives a verdict: recovered, partly recovered or not recovered. A failed recovery is shown as failed.

## How we built it

- **Agents:** Inventory, Procurement, Finance, Operations and Verification. Each has its own role, view of the shop and permitted tools, and returns a structured decision.
- **Orchestrator:** picks the next agent from what is blocking the shop now, so the order changes with the incident. Turns, time, calls, tokens and corrections are capped.
- **Tool layer:** 15 validated tools are the only way to change anything. Each call works on a copy, five bookkeeping rules are recomputed, and only a valid copy is kept.
- **Verification:** seven checks computed from primary records. It never reads what an agent claimed.
- **Stack:** Next.js, React, TypeScript, Tailwind CSS and Zod. The model client works with Gemini or a local Ollama model.

## Error handling

Timed-out tools are retried twice. Repeating a payment never charges twice. Malformed model output is sent back with a correction. If the model stops answering, fixed rules can finish the job, and the run says so. If a visitor leaves, the run still finishes and is saved.

## Challenges we ran into

- **Agents that waited for nothing.** In one live run Operations stood by for a delivery, not knowing that receiving it is what moves time forward. The run stopped at four of eight orders. We clarified the instructions and gave agents a second try.
- **A baseline that was too weak.** Our first single agent saw less of the work than the team did, so we gave it the same list and the same patience. The replaced runs are kept in the repository.
- **Free AI capacity.** The larger free models often stalled. The app now switches to another model, and every decision names the model that made it.

## Accomplishments that we're proud of

- No agent can propose, approve and pay for a purchase alone.
- An agent cannot talk its way to a pass.
- The same shop, tools and checks are used for all three approaches, so the comparison is fair.

## What we learned

We measured all three approaches on the live app, once per disruption, and the AI team did not win:

| | Fixed rules | One AI agent | AI team |
|---|---|---|---|
| Fully recovered | 5 of 6 | 4 of 6 | 3 of 6 |
| Orders delivered | 50 of 51 | 49 of 51 | 48 of 51 |
| Bookkeeping rules broken | 0 | 0 | 0 |

- More agents did not mean better recovery. The AI lost orders by buying replacement stock too late, not by breaking rules.
- Guardrails matter more than good intentions: 44 agent tool calls were refused or failed, and the books stayed correct.
- One run per case is a small sample, so we do not claim the single agent is better than the team.

Finding this out before giving agents real authority is what ChaosOffice is for.

## What's next

Let teams describe their own business and tools, so they can break a copy of it before giving agents authority over the real one.

## Built with

nextjs, react, typescript, tailwindcss, zod, gemini, ollama, vercel, vitest

## Credits and AI disclosure

Third-party components: Next.js, React, Tailwind CSS, Zod, Lucide icons, the Vercel Blob client, the Geist typeface, Vitest and tsx. The live app and benchmark use Google Gemini Flash-Lite models on the free tier. Qwen2.5 7B, run with Ollama, was used during development. The code, prompts and illustrations were made for this hackathon with AI coding assistance from Claude Code. All shop data is simulated.

## Images

- Cover: `images/cover.png` (3:2)
- Logo: `images/logo.png`
- Gallery: `images/start.png`, `images/agents-at-work.png`, `images/verdict.png`, `images/benchmark.png`, `images/phone.png`. The agent pictures show a recorded AI run, as the banner says
- Video thumbnail: `images/thumbnail.png` (16:9)
