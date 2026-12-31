# ChaosOffice

**Break the business. Watch AI rebuild it.**

ChaosOffice is a chaos-testing sandbox for AI workforces. You disrupt a small simulated shop. Five AI agents inspect it, coordinate, use real tools and try to bring it back. Independent checks then decide whether they succeeded.

It answers a question every company giving AI agents real authority will face: **what do they do when things go wrong?**

## Try it

**Live app: [chaosoffice.vercel.app](https://chaosoffice.vercel.app)**

1. Pick a disruption, stack several, or describe your own.
2. Choose who repairs it: the AI team, one AI agent, or fixed rules with no AI.
3. Press **Break the business** and watch every decision, tool call, refusal and retry.

Every benchmark run can also be watched as a recording from the results table.

A failed recovery is reported as failed. All money, orders and suppliers are simulated.

## How it works

```mermaid
flowchart TD
  UI[Dashboard] -->|disruption| API[Run API]
  API --> INC[Incident: changes a fresh shop]
  INC --> ORC[Orchestrator]
  ORC -->|chooses from live state| AG[Inventory · Procurement · Finance · Operations · Verification]
  AG <-->|structured decision| MODEL[(One shared language model)]
  AG -->|requested tool calls| EXEC[Tool layer]
  EXEC -->|only valid changes| STATE[(Versioned session)]
  STATE --> VER[Deterministic verification]
  VER -->|correction| ORC
  ORC -->|event stream| UI
```

- **The model proposes, code disposes.** Agents return structured decisions. The tool layer checks permission, arguments, approval, budget and bookkeeping before anything changes.
- **Agents are chosen by need.** The orchestrator looks at what is blocking the shop now. A double charge starts with Finance; a lost supplier starts with Inventory.
- **Duties are separated.** Procurement proposes, Finance approves, Procurement pays. No agent can do all three.
- **Agents cannot grade themselves.** The verdict comes from code that recomputes cash, stock, approvals and orders from primary records.
- **Failure is expected.** Timeouts are retried, payments cannot be charged twice, and every run has limits on turns, time, calls and tokens.
- **Rules never pose as AI.** If the model stops answering, fixed rules can finish the job, and the run says so.

More detail: [architecture](docs/ARCHITECTURE.md), [data model](docs/DATA_MODEL.md), [benchmarks](docs/BENCHMARKS.md), [progress and test evidence](docs/PROGRESS.md).

## What we found

Each approach repaired the same six disruptions once, on the live app:

| | Fixed rules | One AI agent | AI team |
|---|---|---|---|
| Fully recovered | 5 of 6 | 4 of 6 | 3 of 6 |
| Orders delivered | 50 of 51 | 49 of 51 | 48 of 51 |
| Bookkeeping rules broken | 0 | 0 | 0 |

The AI team did not win. AI runs lost orders by buying replacement stock too late, not by breaking rules. This is a small sample; [method, limits and every recorded run](docs/BENCHMARKS.md).

## Run it locally

Needs Node.js 22 or later.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3800. Fixed rules work straight away. For the AI agents, set one of these in `.env.local`:

- **Gemini:** `GEMINI_API_KEY` and `GEMINI_MODEL`. Google offers a free tier. List several models, separated by commas, to switch when one is busy.
- **Local model:** `OLLAMA_MODEL`, for example `qwen2.5:7b`, with [Ollama](https://ollama.com) running.

Sessions are saved to `.data/` locally. In production, connect a private Vercel Blob store, or apply `supabase/migrations` and set the two Supabase variables.

| Command | What it does |
| --- | --- |
| `npm run verify` | Types, lint, tests and production build |
| `npm run probe -- api_timeout team` | One recovery in the terminal |
| `npm run replay` | Replays the published runs and confirms their verdicts |
| `npm run smoke -- https://…` | Checks a running copy end to end |
| `npm run benchmark` | Measures all three approaches and updates the app's table; `-- --url <address>` measures a running copy |
| `npm run screenshots -- <address>` | Retakes the submission screenshots with Microsoft Edge |

## Built with

Next.js, React, TypeScript, Tailwind CSS, Zod, Lucide icons, the Vercel Blob client, the Geist typeface, Vitest and tsx. The code, prompts and illustrations were made for this project in December 2026, with AI coding assistance from Claude Code.

## License

[MIT](LICENSE)
