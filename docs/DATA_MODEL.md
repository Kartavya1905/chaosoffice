# Data model

> Status: design, implemented from M02.

A **session** is one isolated copy of the shop. It is stored as a single versioned document holding:

| Record | Purpose |
| --- | --- |
| Account | Cash, revenue and the recovery budget, in whole cents |
| Products, inventory | On-hand and reserved units, plus damage and receipts for reconciliation |
| Suppliers | Status and offers: price, delivery time, stock |
| Customer orders | Lines, value, deadline, status |
| Purchase orders | Proposed, authorized, ordered, received or cancelled |
| Spending authorizations | Finance's decision on one purchase, usable once |
| Transactions | Append-only ledger; each has a unique business reference |
| Incidents | What was disrupted, when, and which orders were at risk |
| Agent runs, messages, tool executions | What each agent decided, said and did |
| Verification results | Every check with its evidence |

Benchmark results are stored separately because they compare many sessions.

**Consistency.** Each save names the version it read. If another writer got there first, the save fails instead of overwriting.

**Storage.** One interface with a local adapter for development and persistent adapters for production. The deployment's own filesystem is never used for persistence.
