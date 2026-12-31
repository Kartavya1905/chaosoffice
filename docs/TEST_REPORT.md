# Test report

31 December 2026. "Live" means https://chaosoffice.vercel.app, version `04c8d7a`. Newer results, for version `0acddc5` with 193 tests, are in [FINAL_COLLABORATIVE_AUDIT.md](FINAL_COLLABORATIVE_AUDIT.md).

## Results

| Check | Where | Result |
| --- | --- | --- |
| Type check, lint, production build | Local, GitHub CI | Pass |
| Unit, integration and scenario tests | Local, GitHub CI | 185 of 185 pass |
| Replay of all 18 published runs | Local | 18 of 18 verdicts match |
| Known vulnerabilities in shipped packages | `npm audit --omit=dev` | 0 |
| Smoke test: headers, six disruptions, saving, isolation, bad input | Live | Pass |
| Browser check: walking, walls, keys, map, five desks, one run across views, old links, no 3D, phone | Local and live | Pass |
| View switching with real input | Development build | 54 switches, 0 errors |
| View switching with real input | Live | 27 switches, 0 errors |

## The React error

`Attempted to synchronously unmount a root while React was already rendering`

- **Cause:** the names over the departments used Drei's `Html`, which starts a separate React root for each label and removes it during another root's commit.
- **Fix:** the names are ordinary page elements beside the canvas. A small component inside the scene only moves them.
- **Proof:** `scripts/switch-check.mts` was run on the old code first and reported the error 15 times in 27 switches. On the new code it reports none in 54. Strict Mode stayed on and nothing is suppressed. An earlier version of this check used scripted clicks and missed the error on the old code; it now sends real mouse and keyboard input.

## AI reliability

What went wrong: Google's free tier answered "overloaded" (503) for the first model, and the app asked again too eagerly. On the owner's computer the local model runs without a graphics card, so long answers hit the time limit and the desk showed "Trying again" for minutes.

| Situation | Now |
| --- | --- |
| One model overloaded, limited or slow | The next model takes the decision; the first rests for 20 seconds, doubling up to 5 minutes |
| Daily quota used up, or a wrong model name | That model rests for 30 minutes instead of being asked again |
| Every model fails | Up to a bounded number of tries with growing, slightly random pauses |
| A decision takes too long | It stops after twice the model time limit, now 60 seconds on the live app |
| Still no answer | Fixed rules finish, clearly labelled |

`/api/models` shows which configured models Google offers. All four are offered; only `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite` have been seen answering.

### Real AI runs on the live app

| Runs | Finished by AI | Verdict |
| --- | --- | --- |
| 5 trials before the last instruction change | 5 of 5 | 4 recovered, 1 partly |
| 12 benchmark runs | 12 of 12 | 11 recovered, 1 partly |
| Supplier cancels, watched in the browser | Yes | Recovered, 8 of 8, 19 s |
| Supplier cancels and double charge together | Yes | Recovered, 8 of 8, 20 s |
| A crisis in words ("a burst pipe ruined half the warehouse and head office slashed our spending") | Yes | Partly recovered, 6 of 8. Fixed rules also delivered 6 |

In all 20 runs, fixed rules never had to take over and no bookkeeping rule was broken.

## Frame rate

Production build, 1920 × 1080, headless Microsoft Edge on an AMD Radeon 610M, a very small built-in graphics chip. The previous version was measured just before the new one, on the same busy computer.

| Quality | Previous, entrance and corridor | New, entrance and corridor |
| --- | --- | --- |
| Low | 90 and 87 fps | 93 and 80 fps |
| Medium | 45 and 44 fps | 45 and 41 fps |
| High | 19 and 20 fps | 16 and 19 fps |

## Not tested

- A separate graphics card, Safari, Firefox or a real phone
- Google's daily quota running out on the live app; that path is covered by unit tests with simulated answers
