# Data model

A **session** is one isolated shop with its incident and run, stored as a single versioned document. Types: [`src/types/domain.ts`](../src/types/domain.ts).

| Record | Purpose |
| --- | --- |
| Account | Cash, revenue and the recovery budget, in whole cents |
| Products and stock | On hand, reserved, and the opening, received, shipped and damaged counts used to reconcile it |
| Suppliers | Open or closed, with price, delivery hours and units available |
| Customer orders | Items, value, deadline and status: pending, reserved, fulfilled or lost |
| Purchase orders | Proposed, approved, rejected, ordered, received or cancelled |
| Spending approvals | Finance's decision on one purchase, usable once |
| Transactions | Append-only ledger. Two live entries with the same reference are a duplicate |
| Incident | What was disrupted and what changed |
| Run | Strategy, model, outcome, metrics and the full event log |

The event log holds agent activations, decisions, handoffs, tool calls, results, errors, retries, fallbacks and verification reports. The dashboard and the benchmark evidence are both drawn from it.

## Storage

One interface, [`SessionStore`](../src/lib/state/store.ts), with four implementations:

| Store | Used when | Concurrent writes |
| --- | --- | --- |
| Supabase | Its URL and secret key are set | Update filtered by version |
| Vercel Blob, private | A Blob store is connected | Write conditional on ETag |
| Local files | Development | Version check in one process |
| Memory | Tests, benchmarks, or a host with nothing connected | Version check |

`/api/health` names the store in use, so a deployment without durable storage is visible rather than silent.

Benchmark results are stored in the repository: a summary in `src/data/benchmark.json` and complete run logs in `docs/evidence/runs/`.
