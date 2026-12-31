# Milestones

Work runs continuously from M01 to M11 under the owner's execution override of 30 December 2026. There is one planned stop: the finished-product review before any video work.

Every milestone is tested, recorded in [PROGRESS.md](PROGRESS.md) and committed before the next begins. Status lives here; evidence lives in PROGRESS.md.

| # | Objective | Deliverables and scope | Accepted when | Tests | Needs | Status |
| --- | --- | --- | --- | --- | --- | --- |
| M01 | Foundation | Next.js app, health endpoint, env validation, design docs | App runs; types, lint, tests and build pass; no secrets | Env, health, page | None | Done |
| M02 | Simulated business | State model, seed, validated tools, permissions, storage adapters | Every mutation goes through a tool and invariants hold | Tool, invariant, storage | M01 | Done |
| M03 | Five AI agents | Roles, prompts, decision schemas, model providers | Real model output drives tool calls | Schema, permission, live model | M02 | Done |
| M04 | Orchestration and memory | Dynamic routing, handoffs, budgets, run history | Runs finish alone within limits; order varies by incident | Scripted and live runs | M03 | Done |
| M05 | Chaos and recovery | Six disruptions, custom input, retries, fallbacks | Each disruption changes state; failure is reported as failure | One scenario test each | M04 | Done |
| M06 | Interface | One dashboard: office, chaos panel, feed, results | Usable on desktop and phone, by keyboard | Browser checks | M05 | Done |
| M07 | Benchmarks | Rules, single agent and team on identical starts | Results are measured, stored and reproducible | Runner tests | M05 | Done |
| M08 | Hardening | Security, limits, adversarial cases | No known critical or high defect | Full suite, abuse cases | M06, M07 | Done |
| M09 | Release | Public repository, live deployment | Live app completes a real recovery | Live smoke test | M08 | Done |
| M10 | Documentation | README, architecture evidence | A newcomer can run it from the README | Fresh clone | M09 | Done |
| M11 | Submission pack | Screenshots, cover, copy, script, audit | Everything but the video is ready | Link and claim check | M10 | Done; video deferred |

## 3D office upgrade

| # | Objective | Status |
| --- | --- | --- |
| U01 | Audit, branch and rollback point | Done |
| U02 | Three.js and three views of one run | Done |
| U03 | Office building and furniture | Done |
| U04 | Walking, collisions and interaction | Done |
| U05 | Five animated agents | Done |
| U06 | Live screens and event-driven behaviour | Done |
| U07 | Messages, lighting and operations wall | Done |
| U08 | Manager station, panels, map and settings | Done |
| U09 | Overview and follow camera | Done |
| U10 | Visual review and performance | Done; High needs a stronger graphics card |
| U11 | Regression tests | Done |
| U12 | Deployment | Done |
| U13 | Documentation, pictures and audit | Done |

## Final refinement

| # | Objective | Status |
| --- | --- | --- |
| R01 | React unmount error | Done; reproduced, fixed and checked |
| R02 | AI reliability | Done |
| R03 | Entrance, camera and getting started | Done |
| R04 | Walls, furniture, materials and light | Done |
| R05 | Agents | Done |
| R06 | Event-driven animation | Done |
| R07 | Live screens | Done |
| R08 | Messages | Done |
| R09 | Overview | Done |
| R10 | On-screen information and map | Done |
| R11 | All scenarios and a new benchmark | Done |
| R12 | Regression and performance | Done; High needs a stronger graphics card |
| R13 | Visual audit | Done |
| R14 | Deployment | Done |
| R15 | Submission pack | Done; video deferred |

**Demo video: `DEFERRED — AWAITING EXPLICIT USER APPROVAL`.** No recording, narration, editing or upload happens before that approval.
