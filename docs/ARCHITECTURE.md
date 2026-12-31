# Architecture

ChaosOffice is one Next.js application. A visitor's disruption starts a run on the server, and the run streams back as it happens.

```mermaid
flowchart TD
  UI[3D office, overview or dashboard] -->|POST /api/runs| API[Run API]
  API -->|new shop| INC[Incident]
  INC --> ORC[Orchestrator]
  ORC -->|next agent, chosen from live state| AG[Agent turn]
  AG -->|role prompt, state, memory| MODEL[(One shared language model)]
  MODEL -->|decision as JSON| AG
  AG -->|tool calls| EXEC[Tool layer]
  EXEC -->|copy, change, check, commit| STATE[(Session)]
  STATE --> ORC
  ORC -->|nothing left to do| VAG[Verification agent]
  VAG -->|correction| ORC
  VAG --> VER[Deterministic verification]
  VER -->|verdict and metrics| UI
  ORC -.->|model unavailable| RULES[Fixed rules, labelled]
  RULES --> EXEC
  STATE -->|conditional writes| STORE[(Blob, Supabase or local files)]
```

## One run, step by step

1. The API checks the request, creates a shop and applies the disruption. Words typed by a visitor are only ever mapped to a known disruption.
2. The orchestrator lists the work the shop needs now and picks the most urgent item. A handoff from the previous agent is honoured if that agent really has work.
3. The agent gets its role, the part of the state it needs, recent shared memory and any message addressed to it. It returns one decision: a summary, evidence, up to eight tool calls and a handoff.
4. Each tool call passes through the tool layer. Results, including refusals, go into shared memory.
5. When no agent can make progress, the Verification agent audits the result and may send work back, at most twice.
6. Code computes the verdict: recovered, partly recovered or not recovered.

## One run, three views

`App.tsx` holds the only simulation state. The 3D office, the overview and the dashboard all read it, so switching views cannot restart, repeat or change a run. See [THREEJS_OFFICE.md](THREEJS_OFFICE.md).

## The tool layer

[`executeTool`](../src/lib/tools/execute.ts) is the only path from an agent to the business. Every call goes through these steps in order:

1. The tool exists and this role may use it.
2. The arguments match a strict schema.
3. Simulated outages apply. Only timeouts are retried, with growing pauses.
4. The change is made to a **copy** of the state.
5. Five bookkeeping rules are recomputed. If the call would break one, the copy is thrown away.
6. The copy becomes the state and the event is recorded.

Repeating a finished action returns the earlier result and charges nothing.

## Who may do what

| Agent | Reads | Changes |
| --- | --- | --- |
| Inventory | Stock and demand | Reserve or release stock |
| Procurement | Supplier offers | Propose, withdraw and place purchases |
| Finance | Budget and ledger | Approve or reject spending, reverse double charges |
| Operations | Orders and deliveries | Ship orders, receive deliveries |
| Verification | Everything it audits | Nothing |

No single agent can propose, approve and pay for a purchase.

## Verification

[`verify`](../src/lib/verification/checks.ts) never reads what an agent said. It recomputes everything from primary records.

- **Constraints:** cash equals the ledger and is not negative; spending is within budget; every purchase has exactly one matching approval; stock counts reconcile; each delivered order was paid once.
- **Goals:** no duplicate charge remains; every order was delivered on time.

"Recovered" needs all seven. If constraints hold but some orders were missed, the result is "partly recovered".

## When things fail

| Failure | Response |
| --- | --- |
| Supplier timeout | Up to two retries, then the agent sees the failure and must find another way |
| Malformed or endless model output | Asked again with a correction, up to three attempts |
| One model stalls, refuses or hits a limit | The next model in the list gets the same request, and the failing one rests for a while; each decision records which model made it |
| A daily quota is used up, or a model does not exist | That model is left alone for 30 minutes |
| Every model fails | Tries again a limited number of times with growing, slightly random pauses, and gives up on a decision after twice the model time limit |
| Model unavailable | Fixed rules finish the job; the feed, the result and the saved run say so |
| Agent makes no progress | It gets a second try, then is skipped until something changes |
| Any limit reached | The run ends and is judged on what was really achieved |
| Visitor leaves | The run finishes and is saved |
| Storage fails or its free quota runs out | The run continues; the visitor is told it was not stored |

Turns, time, tool retries, model calls and tokens are all capped per run.

## Model providers

Gemini and Ollama speak the same chat-completions protocol, so one [client](../src/lib/providers/chat-completions.ts) serves both. The JSON schema sent with each request lists only the tools that agent may use.

## Security

- Secrets stay on the server, and error messages from the model service are never forwarded.
- Session ids are random UUIDs, checked before they are used in a path. Anyone with the link can view that simulated run.
- Requests from other sites are refused, body size is limited, and each address is limited to 12 runs in five minutes. AI runs are limited further: 3 at once, 8 per address in five minutes and 30 an hour in total. These counts are kept per server instance, so they slow abuse rather than guarantee a quota.
- Agents have no shell, database, network or file access.
- Responses carry a content security policy. It allows inline scripts, which Next.js needs for static configuration without nonces.

## Decisions worth knowing

- **One model call may request several tools.** That keeps a run to roughly ten calls, which matters on free quotas.
- **A session is one document.** Its version, or the store's ETag, must be unchanged for a write to succeed. This gives atomic saves and isolation without multi-table transactions.
- **Every run gets a new shop.** Runs cannot interfere, and all strategies start from identical conditions.
- **Simulated time moves only when a delivery is received.** Choosing a slow supplier therefore has real consequences for deadlines.
