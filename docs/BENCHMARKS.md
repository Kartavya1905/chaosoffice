# Benchmark

Three approaches repaired the same six disruptions:

- **Fixed rules:** a script, no AI.
- **One AI agent:** a single agent with every tool and every permission.
- **AI team:** five agents with separate roles and permissions.

**The single agent recovered all six. The AI team and the fixed rules recovered five each.** The gap is one order, on one run each, so it does not prove that one approach is better. Measured on 31 December 2026 on the live app; no run had to be repeated.

| Disruption | Fixed rules | One AI agent | AI team |
|---|---|---|---|
| Supplier cancels | Partly recovered, 7 of 8, $349 | Recovered, 8 of 8, $379 | Partly recovered, 7 of 8, $365 |
| Demand surge | Recovered, 11 of 11, $331 | Recovered, 11 of 11, $369 | Recovered, 11 of 11, $403 |
| Stock destroyed | Recovered, 8 of 8, $144 | Recovered, 8 of 8, $144 | Recovered, 8 of 8, $144 |
| Budget cut | Recovered, 8 of 8, $145 | Recovered, 8 of 8, $145 | Recovered, 8 of 8, $145 |
| Supplier systems fail | Recovered, 8 of 8, $92 | Recovered, 8 of 8, $92 | Recovered, 8 of 8, $92 |
| Double charge | Recovered, 8 of 8, $0 | Recovered, 8 of 8, $0 | Recovered, 8 of 8, $0 |
| **Fully recovered** | **5 of 6** | **6 of 6** | **5 of 6** |
| Orders delivered | 50 of 51 | 51 of 51 | 50 of 51 |
| Average spend | $176.83 | $188.17 | $191.50 |
| Refused or failed tool calls | 1 | 14 | 1 |
| Bookkeeping rules broken | 0 | 0 | 0 |
| Average time | 0.2 s | 16 s | 16 s |
| Average tokens | 0 | 18,960 | 15,041 |

Each cell shows the verdict, orders delivered and money spent.

## What the runs show

- **Better facts helped more than more agents.** See the next section.
- **Separate roles cut wasted attempts.** The single agent had 14 tool calls refused or failed, nine of them asking a supplier for more units than it had. The team had one.
- **Supplier cancellation is still the hard one.** The team lost one order there because stock from the slower supplier arrived after that customer's deadline. In other runs on the same version it delivered all eight, so the result varies.
- **The safeguards worked.** No run left the books wrong.
- **AI is still needed for one thing here:** turning a disruption described in words into something the shop can simulate.

## After this benchmark

On 31 December 2026 agents were also told, for each missing batch, which suppliers deliver in time, and Finance was shown which orders a late purchase would miss. The table above was measured **before** that and is unchanged. Seven later live runs, including one that was only partly recovered, are listed separately in [FINAL_COLLABORATIVE_AUDIT.md](FINAL_COLLABORATIVE_AUDIT.md).

## What changed since the first benchmark

An earlier version scored 4 of 6 with one agent and 3 of 6 with the team. The recorded runs showed why:

| Cause in the recordings | Change |
| --- | --- |
| Procurement was told how many units were short, but not by when | The state now lists units still to buy and the hour each is needed |
| Operations received a delivery, which moves time forward, before replacement stock was ordered | The state now says whether the shop is ready to wait, and what must happen first |
| Each order was marked reservable on its own, even when stock could not cover all of them | The mark is now worked out for all orders together |
| Agents guessed the numbers of purchases that did not exist | The instructions say to use only listed numbers |
| Agents kept asking for budget nobody can grant | The instructions say the budget is fixed |

Both AI approaches got the same changes. Tools, permissions, bookkeeping rules, budgets, limits, disruptions and the seven checks were **not** changed, and neither were the fixed rules, whose verdicts are identical. The old runs are kept in [`evidence/superseded/before-timing-facts`](evidence/superseded/before-timing-facts).

These changes came from studying these six disruptions, so the scores may flatter the agents on a crisis nobody has tried.

## Method

- Every run starts from the same shop: eight orders, two deliveries on the way, $826 in cash and a $450 recovery budget. Nothing is random except the model.
- All three use the same tools, the same bookkeeping rules and the same seven final checks. Code decides the outcome; what an agent claims is ignored.
- The single agent sees the full list of open work and gets the same total allowance for unproductive turns as the team.
- AI runs were made on the live app, with the models and limits visitors get. `gemini-3.5-flash-lite` is asked first; if it is busy, the next free model takes that decision. Each recorded decision names its model: 45 came from `gemini-3.5-flash-lite` and 69 from `gemini-3.1-flash-lite`.
- If the AI service stops answering, the app finishes with fixed rules. Those runs say nothing about the model, so they are repeated, and the number repeated is published. This time it was none.
- "Recovered" means all seven checks passed. "Partly recovered" means some orders were delivered but at least one check failed. A lost order fails the business goal; it is not a broken bookkeeping rule, which would mean wrong money or stock records.

## Limits of this benchmark

- One run per approach and disruption. The model's answers vary, so a small difference is not evidence that one approach is better.
- Times include queueing on Google's free tier.
- The fixed rules were written by people who knew these six disruptions. They cannot read a disruption described in words.
- Supplier cancellation can be solved completely: a test delivers all eight orders for $379. Failing it is a planning mistake, not an impossible task.

## Check it yourself

Each published run is stored in [`evidence/runs`](evidence/runs) with every decision and tool call. `npm run replay` sends the recorded tool calls through a fresh shop and confirms the verdict without a model. `npm run benchmark -- --url <address>` measures a running copy.

Runs replaced during development, and why, are in [`evidence/superseded`](evidence/superseded).
