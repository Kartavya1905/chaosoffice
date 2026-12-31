# 3D office: final audit

Written before the outside review. The later results are in [FINAL_COLLABORATIVE_AUDIT.md](FINAL_COLLABORATIVE_AUDIT.md).

31 December 2026, after the final refinement. Scores are the builder's own judgement from screenshots and tests, not an outside review. 10 would mean nothing worth improving. Measurements are in [TEST_REPORT.md](TEST_REPORT.md).

## Technical

| Category | Score | Why |
| --- | --- | --- |
| React and Three.js structure | 9 | One canvas and one React root for the page; no lifecycle errors under real input |
| AI reliability | 8 | 20 of 20 real runs finished on AI; still depends on a free service that is often overloaded |
| Agent results | 8 | 11 of 12 benchmark runs fully recovered; one run each is a small sample |
| Live data | 9 | One event stream for all views; nothing on a screen is invented |
| Tests | 9 | 185 tests, replayed evidence and browser checks; one browser family only |
| Performance | 7 | Fine on Low and Medium; High is too slow for small graphics chips |
| Accessibility | 7 | Keyboard, buttons, focus, reduced motion and a full dashboard; the 3D scene is not described to screen readers |
| Deployment | 9 | Live, checked, with tagged ways back |

## Visual

| Category | Score | Why |
| --- | --- | --- |
| First impression | 8 | Name, tagline, corridor and manager station at once; only one agent is visible from the entrance, and it is small |
| Environment | 8 | Furnished walls and distinct areas; stylised, not realistic, and the desks share one layout |
| Agents | 8 | Five recognisable robots with working hands and faces; simple legs, and they never stand up |
| Animation | 8 | Every meaningful movement follows a recorded event |
| Screens | 9 | Real records, readable from the visiting spot; the smaller agent screens need a step closer |
| Messages | 8 | Path, floor rings and a readable card from above; when standing at a desk, the card can be out of view |
| Overview | 9 | Fits the window, names never overlap, turns and zooms by button |
| On-screen information | 8 | Full messages and clear prompts; the map text is small |
| Lighting and materials | 8 | Bright and readable, furniture sits on the floor; reflections are simple |

## Submission readiness

Everything except the required video and the owner's submission is ready.

## Known limits

- No critical or high defects are open.
- Small graphics chips run Medium at about 41 to 45 frames a second. Automatic moves down below 36.
- The 3D code is about 1.5 MB before compression. Phones and visitors who choose the dashboard by link do not download it.
- Free AI capacity limits live runs to roughly 60 a day.
- Results vary between runs: the AI team recovered the supplier cancellation completely in one live run and lost one order in the benchmark.
