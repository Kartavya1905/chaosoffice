# Architecture

> Status: design. PROGRESS.md records which parts exist.

```mermaid
flowchart TD
  UI[Dashboard] -->|disrupt| API[Simulation API]
  API --> INC[Incident manager]
  INC --> ORC[Orchestrator: bounded state machine]
  ORC -->|picks from live state| AG[Inventory · Procurement · Finance · Operations · Verification]
  AG -->|structured decision| MODEL[(One shared language model)]
  AG -->|requested tool calls| EXEC[Tool layer: permission, schema, idempotency, faults, invariants]
  EXEC --> STATE[(Versioned session state)]
  STATE --> VER[Deterministic verification]
  VER -->|corrective request| ORC
  VER --> RES[Verdict and metrics]
  EXEC --> LOG[Execution events]
  ORC --> LOG
  LOG -->|streamed| UI
  RES --> UI
```

## Decisions

1. **One Next.js application.** The simulation, orchestration and UI ship together; nothing here needs a second service.
2. **The model proposes, code disposes.** A model returns a structured decision. The tool layer checks role, arguments, authorization and invariants before anything changes.
3. **One model call can request several tools.** This keeps a run to a handful of calls, which matters on free inference quotas.
4. **Routing follows state.** The orchestrator honours a sensible handoff, otherwise it looks at what is blocking recovery and activates the agent that can act.
5. **Two kinds of verification.** The Verification agent reviews and can demand corrections, but the final verdict comes from deterministic checks no model can override.
6. **The session is the unit of consistency.** Each session is one versioned document. A write succeeds only if the version is unchanged, which gives isolation and safe concurrency without cross-table transactions.
7. **Runs stream over the request that starts them.** Work is bounded well under the hosting limit and state is saved at each turn, so a reload shows what really happened.
8. **Providers are configuration.** Gemini, Vercel AI Gateway and local Ollama all speak the same chat-completions protocol, so one client serves all three.

## Limits on every run

Agent turns, tool retries, wall-clock time, model calls and tokens are capped by environment settings. Reaching a cap ends the run as unresolved, never as success.
