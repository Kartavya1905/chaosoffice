# Final collaborative audit

31 December 2026. ChatGPT reviewed ChaosOffice twice in the owner's own conversation, from screenshots and written evidence. Claude Code checked each point in the code, corrected what was real, and tested the result. ChatGPT did not run the app, read the code or repeat the tests, and said so. Its scores are opinions, not judging results.

- Live: https://chaosoffice.vercel.app, app code at commit `0acddc5`. Later commits only change documents and pictures.
- Reviewed in cycle 2: commit `21dd121`. The two points ChatGPT raised then were fixed in `0acddc5` and have not been reviewed again.
- Way back: tag `pre-review` (`ddbfc36`).

## Scores ChatGPT gave

| | Cycle 1 | Cycle 2 |
| --- | --- | --- |
| Overall | 8.6 | 8.8 |
| Visual | 8.8 | 8.7 |
| Architecture | 9.1 | 9.0 |
| Innovation | 9.2 | 9.3 |
| User experience | 8.5 | 8.8 |
| Reliability | 7.8 | 8.3 |
| Transparency | 7.0 | 9.6 |
| Hackathon potential | 9.0 | 9.1 |
| Submission readiness | 7.0 | 7.5 |

Cycle 2 verdict: "conditional approval". M1, M2, M4, M5 and M6 resolved; M3 and M7 partly resolved; no redesign and no third development cycle. A third cycle was allowed but not used.

## What was found and what was done

| Point | Raised by | Real? | Correction |
| --- | --- | --- | --- |
| Recordings are too easy to mistake for live AI | Both | Yes | A label in every view, in agent panels and in results: live AI, recorded AI, fixed rules or fallback. It stays after the run ends. Recordings show their date and run number |
| The AI team loses ORD-1005 when the supplier cancels | Both | Yes | See below |
| Complete AI outage not tested in a running app | ChatGPT | Yes | Tested against a fake AI server, see below |
| Visitors could use up the free AI quota | Both | Yes | 3 AI runs at once, 8 per visitor in five minutes, 30 an hour for everybody, per server |
| No obvious way to watch a recording | ChatGPT | Yes | "Watch a recorded AI recovery" on the first screen, beside "Start a live AI experiment" |
| Recordings cannot be paused or restarted | Both | Yes | Pause, resume and play again |
| "Healthy" shown during a crisis | Both | Yes | It described stock only. An open incident now shows Disrupted, At risk or Recovering |
| Main results are lost among small numbers | ChatGPT | Yes | Orders, losses, checks, spending and time come first. "Execution time" unless fully recovered |
| Dashboard shows people, the office shows robots | ChatGPT | Yes | The dashboard draws the same robots |
| Benchmark limits not prominent | ChatGPT | Yes | The heading says it is exploratory, one run each, tuned on the same six disruptions, and no proof of a winner |
| "Rules broken: 0" beside a lost order looks contradictory | ChatGPT, cycle 2 | Yes | Now "Bookkeeping rules broken". A lost order fails the goal, not the books |
| The $533 minimum needs proof | ChatGPT, cycle 2 | Yes | A test tries every split of purchases over the suppliers and confirms it |
| One limit across all servers | ChatGPT, cycle 2 | Yes, open | Would need shared storage for counters. ChatGPT agreed it need not block submission. If the quota runs out, fixed rules and recordings still work |
| Separate refused from failed tool calls | ChatGPT | Optional | Not done. The published totals count both together; the label says "refused or failed" |

Claude Code also found, while testing: the first version of the limit on simultaneous AI runs let all five test runs through, because it counted them too late. It now counts them on arrival; three start and two are refused.

## Before and after

Left: live before the review. Right: live after it.

![First screen](evidence/collaborative-audit/landing.jpg)
![Recorded run](evidence/collaborative-audit/recording.jpg)
![Result](evidence/collaborative-audit/result.jpg)
![Dashboard](evidence/collaborative-audit/dashboard.jpg)
![Benchmark](evidence/collaborative-audit/benchmark.jpg)

The two result pictures show different runs: a cancelled supplier before, a demand surge after.

## Supplier cancellation

**Cause.** Procurement saw deadlines and delivery hours in separate lists and had to compare them itself. Finance approved purchases without seeing when they would arrive.

**Correction.** One calculation matches stock and purchases to orders by deadline, for any product, supplier or order. Procurement is told which suppliers are in time and how late the others are. Finance sees which orders a purchase would miss before approving it. Late purchases stay possible. No order, supplier, price or sequence is written into the fix; a test changes the lead times and deadlines and checks that the advice follows.

**Live runs after the correction.** All seven are listed, none was finished by fixed rules, and all are saved in [`evidence/after-deadline-facts`](evidence/after-deadline-facts).

| Crisis | Result | Spent | Time |
| --- | --- | --- | --- |
| Supplier cancels | Recovered, 8 of 8 | $415 | 13 s |
| Supplier cancels | Recovered, 8 of 8 | $399 | 17 s |
| Supplier cancels | Recovered, 8 of 8 | $379 | 61 s |
| Supplier cancels and double charge, a new combination | Recovered, 8 of 8 | $399 | 22 s |
| Supplier cancels and supplier systems fail, a new combination | Partly recovered, 7 of 8 | $404 | 87 s |
| Demand surge | Recovered, 11 of 11 | $359 | 50 s |
| Demand surge, started from the first screen | Recovered, 11 of 11 | $331 | 26 s |

Saving every order in the fifth run costs at least $533 and the budget is $450, so 7 of 8 was the most possible.

Before the correction the result varied: the published benchmark run and the run made for the first review both lost ORD-1005, while some other runs saved it. Three successes in a row are encouraging, not proof.

Demand surge is now the suggested first crisis. That is a choice for newcomers, not part of this correction.

## AI outage test

Production build on the owner's computer, connected to a fake AI server. This was not a real outage of the live service.

| Situation | What happened |
| --- | --- |
| Every request refused | 3 tries, then fixed rules. 11 s in total |
| AI fails after one decision | That decision stays, fixed rules finish, the duplicate charge is reversed once |
| AI server never answers | 2 tries of 5 s, then fixed rules. 11 s in total |

In all three the run was labelled as fallback, no later step was claimed as AI, no bookkeeping rule was broken and nothing was paid twice. Taking over with a backup model is covered by tests and was seen in real live runs.

![Fallback result in the outage test](evidence/collaborative-audit/outage-test-local.jpg)

## Live and recorded runs

- **Live:** each decision comes from a Gemini model during the run and names the model. The app sends no AI request until a visitor starts a run.
- **Recorded:** the decisions and times are read from a saved benchmark run. No AI is called. The original tool calls run again on a new shop, and all 18 recordings still give their published verdict.

## Benchmark

Unchanged, and marked as measured before the deadline correction: fixed rules 5 of 6, one agent 6 of 6, AI team 5 of 6, one run each. The seven runs above are not mixed into it. It shows trade-offs and does not show that a team beats one agent. [Method and limits](BENCHMARKS.md).

## Regression results

| Check | Result |
| --- | --- |
| Types, lint, production build, GitHub CI | Pass |
| Automated tests | 193 of 193 (185 before) |
| Browser checks, live: walking, walls, manager, five agents, all views, no 3D, phone size | 32 of 32 |
| Service checks, live: six disruptions, saving, separate sessions, visitor leaving, bad input | 27 of 27 |
| View switching during runs | 18 on a development build and 18 live, 0 errors |
| Recordings replayed | 18 of 18 match |
| Known vulnerabilities in packages | 0. This is not a security certificate |
| Repository, app and recording link without signing in | Reachable |
| Firefox, Safari, a real phone | **Not tested** |

## Remaining limits

- Free AI models are often overloaded; live runs took 13 to 87 seconds.
- About 28 AI runs were made today, an estimated 400 to 480 of roughly 1,000 daily requests. Google's own counter was not read.
- AI limits are counted per server, so they slow abuse and do not guarantee a total.
- High graphics quality reaches 16 to 19 frames a second on a small graphics chip. Automatic is the default.

## Final assessment

- **Visual:** ready. The remaining ideas are optional.
- **Technical:** ready. No known critical defect.
- **Submission:** not complete. The video is a required deliverable and does not exist.

## Owner actions before 10:15 am EST

1. Approve or decline video production. `DEFERRED — AWAITING EXPLICIT USER APPROVAL`
2. Confirm eligibility. Registration on Devpost is done.
3. Approve the final submission.
