# 3D office: final audit

31 December 2026. Scores are the builder's own judgement from screenshots and tests, not an outside review. 10 would mean nothing worth improving.

## Measured frame rate

Production build, 1920 × 1080, headless Microsoft Edge on an **AMD Radeon 610M**, a very small built-in graphics chip. Four seconds at each place.

| Quality | Entrance | Corridor |
| --- | --- | --- |
| Low | 99 fps | 98 fps |
| Medium (what Automatic settles on here) | 49 fps | 49 fps |
| High | 17 fps | 20 fps |

Not measured: a separate graphics card, Safari, Firefox, or a real phone. Phone layout was checked in an emulated 390 × 844 screen.

## Scores

| Category | Score | Why |
| --- | --- | --- |
| Three.js implementation | 9 | Merged static geometry, adaptive quality, clean disposal checked by repeated switching |
| Environment | 8 | Complete, furnished office with distinct areas; stylised, not realistic |
| Character appearance | 8 | Five recognisable robots; simple hands and legs |
| Animation | 8 | Jointed arms, typing, gestures and reactions from real events; no walking or standing up |
| Movement | 8 | Smooth walking and sliding along walls; no stairs, crouching or gamepad |
| Interaction | 8 | Every target works by key, click and button |
| Live agent integration | 9 | One event stream for all views; a real AI run was followed on the live app |
| Monitor accuracy | 9 | Screens draw the shop's own records; long supplier names are shortened |
| Communication visualisation | 8 | Only real messages; the card is easy to miss when standing at a desk |
| Lighting and materials | 8 | Bright and readable; High adds contact shadows |
| UI and UX | 8 | Clear and compact; new visitors still have to learn the controls |
| Performance | 7 | Good on Low and Medium; High is too slow for small graphics chips |
| Accessibility | 7 | Keyboard, buttons, focus, reduced motion and a full dashboard; the 3D scene itself is not described to screen readers |
| Backend preservation | 10 | No change to agents, tools, orchestration, simulation or API |
| Innovation | 9 | A walkable office where nothing on show is staged |
| Deployment stability | 8 | Live and checked, with a tagged way back; new today |
| Submission readiness | 7 | Everything but the required video and the owner's submission |

## Known limits

- No critical or high defects are open.
- With three 3D browsers running at once on this small chip, one automated check timed out once. It did not happen again in 100 further view switches or on repeat runs. If graphics memory runs out, the app is built to open the dashboard and carry on.
- The first check after the final deployment failed once: holding W for 0.9 seconds moved the visitor 0.87 m, and the check expects at least 1 m. Two repeats on the live site passed. The likely cause is slow first frames, because each frame's step is capped to keep people from passing through walls.
- The 3D code is about 1.5 MB before compression. Phones and visitors who choose the dashboard by link do not download it.
- Free AI capacity still limits live runs to roughly 60 a day.
