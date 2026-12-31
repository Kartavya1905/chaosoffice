# The 3D office

A first-person office where every screen, movement and message comes from the run's recorded events.

## Controls

| Key | Action |
| --- | --- |
| W A S D, up and down arrows | Walk |
| Mouse, or left and right arrows | Look. Click to capture the mouse, or drag |
| Shift | Walk faster |
| E or click | Use what you are looking at |
| M | Map; choose a place to go there |
| O | Overview from above |
| R | Back to the entrance |
| C | Dashboard |
| Esc | Release the mouse, or close a panel |

The overview has buttons to turn, zoom and fit the whole office. Touch screens get a thumb pad. Everything can also be reached with buttons, without walking.

## How it is connected

```mermaid
flowchart LR
  RUN[Run API event stream] --> HOOK[useSimulation, one instance in App.tsx]
  HOOK --> DASH[Dashboard]
  HOOK --> ADAPT[state-adapter: events to agent status]
  ADAPT --> SCENE[Agents, screens, lights, messages]
  ADAPT --> HUD[Panels, map, activity]
  HUD -->|same start, watch and reset| HOOK
```

- `state-adapter.ts` is a pure function from events to what each agent is doing. It cannot start work or call a model.
- Nothing in the render loop sends a request. Opening the office costs no AI quota.
- Agents only type after a tool event, only gesture when a real message was sent, and only look troubled after a refusal or error. Breathing, blinking and looking at a visitor are ambient and carry no meaning.
- Events are shown at half the dashboard's speed so people can walk between desks. Times in the log are the original ones.
- With one AI agent or fixed rules, the desk whose job is being done lights up.

## Where things are

| File | Job |
| --- | --- |
| `lib/immersive/office-config.ts` | One floor plan for walls, collisions, targets, map and camera |
| `lib/immersive/movement.ts` | Walking, sliding along walls, what the visitor is looking at |
| `components/immersive/build-office.ts`, `kit.ts` | Furniture, merged into one mesh per material |
| `components/immersive/AgentCharacter.tsx` | The five agents and their movement |
| `components/immersive/screens.ts` | Everything drawn on a screen |
| `components/immersive/OverviewLabels.tsx` | Names over the office from above: page elements moved by the scene |
| `components/immersive/CameraRig.tsx` | Walking, overview and follow camera |
| `components/immersive/ImmersiveOffice.tsx` | On-screen controls and panels |

## Picture quality

| Level | What it adds |
| --- | --- |
| Low | Soft patches under furniture, no sun shadows or desk lamps, normal resolution |
| Medium | Sun shadows, coloured desk light, up to 1.5× resolution |
| High | Contact shadows, glow, up to 2× resolution |

Automatic starts at Medium, moves down below 36 frames a second and tries High once above 57. Screens repaint only when their records change, for at most a few milliseconds per frame, and sun shadows are redrawn every twelfth frame.

## When 3D is not possible

- No WebGL, or the graphics context is lost: the dashboard opens with a short explanation and the run continues.
- Phones: the 3D code is not downloaded unless the visitor asks for it.
- Reduced motion: no camera glides and calmer agents. It follows the system setting and can be changed.

## Checks

`npm run check:office -- <address>` drives a real browser through all of the above. `npx tsx scripts/switch-check.mts <address>` switches views with real input; run it on `npm run dev`, where React reports lifecycle mistakes. `npx tsx scripts/frame-rate.mts <address>` measures frame rates. Do not use Drei's `Html` in this scene: it caused the React error described in [TEST_REPORT.md](TEST_REPORT.md).
