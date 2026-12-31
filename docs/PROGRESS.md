# Progress log

Newest last. Only results that were actually observed are recorded here.

## M01: foundation (30 December 2026) — complete

- Next.js 16.5.3, React 19.3.1, TypeScript 5.9.3, Tailwind CSS 4.3.3, Zod 4.6.7, Vitest 5.1.2, ESLint 10.17.0 on Node 26.13.0
- Type check, lint and production build pass; 12 of 12 tests pass
- Production server started locally on port 3800; `/api/health` returned 200 with `status: ok`, `/` returned 200
- Install reported 0 known vulnerabilities
- Hackathon rules read from Devpost and recorded, including the deadline
- Not done by choice: Cache Components is off, because all data is live

## M02 to M05: shop, agents, orchestration and disruptions (30 December 2026)

- 15 validated tools, role permissions, idempotent payments, five bookkeeping rules checked on every call
- Five agents plus a single-agent baseline and a fixed-rules baseline, all on the same tool layer
- Six disruptions, combinations, and custom text mapped to a known disruption
- 77 of 77 tests passed after this work; 89 of 89 after the run API and storage
- Fixed rules, one run each: supplier cancellation partly recovered (7 of 8 orders); demand surge (11 of 11), stock shortage, budget cut, payment timeout and double charge (8 of 8 each) recovered
- Local model `qwen2.5:7b` was seen choosing real tools, being refused and adjusting. Those first two trial runs were stopped before they finished

## M06: interface (30 December 2026)

- Checked in a browser against the production build at 1440, 1024 and 375 pixels wide: no sideways scrolling, no console errors, saved runs survive a reload
- Fixed during review: main button below the fold, feed not following new entries, phone scroll position, closing text that did not match the outcome
- 92 of 92 tests passed

## M08: hardening (30 December 2026)

- 107 of 107 tests passed; type check and lint clean; `npm audit --omit=dev` reported 0 vulnerabilities
- `scripts/smoke.mjs` passed against the local production build with fixed rules: security headers, all six disruptions in parallel, saved and isolated sessions, a run that outlives its visitor, bad input refused

## M09: release (31 December 2026)

- Public repository created; CI passes on Linux
- Live at https://chaosoffice.vercel.app with a private Vercel Blob store
- The first live smoke test failed: saves were refused because compressed reads return weak ETags. Fixed, covered by a test, and the full smoke test then passed on the live site
- Runs now continue, and say so, if storage is unavailable
- Benchmark runs can be watched as labelled recordings
- Gemini connected with the owner's free key. The first live AI runs timed out because free capacity for the larger models is unreliable; the app now switches between models and records which one made each decision
- One live run stopped at 4 of 8 orders because the Operations agent did not know that receiving a delivery moves time forward. The instructions were clarified, and the next live AI team run finished in 52 seconds with 7 of 8 orders
- Benchmark: 18 runs on the live app, none repeated, every verdict confirmed by replay. Results in `BENCHMARKS.md`
- Release checks on the live app: 27 smoke checks, a custom disruption, a refused prompt injection, and an AI team run in the browser with no console errors

## 3D office upgrade (31 December 2026)

Rollback point: tag `pre-immersive`. Work happened on `feature/immersive-threejs-office` and was merged only after every check below passed.

- 174 of 174 unit and integration tests, types, lint, production build and GitHub CI pass; `npm audit --omit=dev` reports 0 vulnerabilities
- `check:office` passes locally and on the live app: walking, walls, keys, drag, map, all five agents, one request for one run across view switches, the same verdict in every view, old links, six round trips between views, no 3D graphics, and phones
- The original smoke test still passes on the live app
- One real AI team run was watched from the 3D office on the live app: 7 of 8 orders, partly recovered, 0 rules broken, no browser errors
- Defect found and fixed by the check: leaving the 3D view was mistaken for a graphics failure and locked the visitor into the dashboard
- Defects found in pictures and fixed: dark ceiling, cut-off sign, monitors and lamps hiding agents, flickering jackets, camera passing through walls while following
- Frame rate and scores: [IMMERSIVE_FINAL_AUDIT.md](IMMERSIVE_FINAL_AUDIT.md)

## Final refinement (31 December 2026)

Rollback point: tag `pre-refinement`. Evidence: [TEST_REPORT.md](TEST_REPORT.md).

- The React unmount error was reproduced on the old code (15 times in 27 switches), traced to Drei's `Html` labels and fixed (0 in 54)
- Overloaded AI models are now rested and replaced instead of being asked repeatedly; 20 real AI runs on the live app, none finished by fixed rules
- Agents were given facts they had been missing. New benchmark: fixed rules 5 of 6, one agent 6 of 6, team 5 of 6, none repeated, every verdict confirmed by replay. The old 18 runs are kept
- The office got a new entrance view, wall panels, shelves, prints, soft shadows under furniture, a live screen for each agent, clearer messages, a closer overview and notices that show their full text
- Found and fixed on the way: opening the overview from a link showed a tiny office with overlapping names
- 185 of 185 tests, CI, smoke test and browser checks pass on the live version

## Review with ChatGPT (31 December 2026)

Rollback point: tag `pre-review`. Evidence: [FINAL_COLLABORATIVE_AUDIT.md](FINAL_COLLABORATIVE_AUDIT.md).

- Two review cycles: 8.6, then 8.8 of 10 with conditional approval. No redesign asked for
- Every run is labelled live, recorded, fixed rules or fallback in every view; recordings can be paused and restarted
- Agents see which suppliers deliver in time. Seven new live AI runs: six fully recovered, one reached the most its budget allowed
- A complete AI outage was tested against a fake AI server; AI runs have their own limits
- 193 of 193 tests, CI, smoke test and browser checks pass on the live version
