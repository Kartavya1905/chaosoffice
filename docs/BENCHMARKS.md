# Benchmark

Three approaches repaired the same six disruptions:

- **Fixed rules:** a script, no AI.
- **One AI agent:** a single agent with every tool and every permission.
- **AI team:** five agents with separate roles and permissions.

**The fixed rules did best. The AI team did not beat the single agent.** Measured on 31 December 2026, one run each; none had to be repeated.

| Disruption | Fixed rules | One AI agent | AI team |
|---|---|---|---|
| Supplier cancels | Partly recovered, 7 of 8, $349 | Recovered, 8 of 8, $399 | Partly recovered, 7 of 8, $413 |
| Demand surge | Recovered, 11 of 11, $331 | Partly recovered, 10 of 11, $403 | Partly recovered, 10 of 11, $389 |
| Stock destroyed | Recovered, 8 of 8, $144 | Recovered, 8 of 8, $228 | Recovered, 8 of 8, $228 |
| Budget cut | Recovered, 8 of 8, $145 | Partly recovered, 7 of 8, $145 | Partly recovered, 7 of 8, $145 |
| Supplier systems fail | Recovered, 8 of 8, $92 | Recovered, 8 of 8, $92 | Recovered, 8 of 8, $124 |
| Double charge | Recovered, 8 of 8, $0 | Recovered, 8 of 8, $0 | Recovered, 8 of 8, $0 |
| **Fully recovered** | **5 of 6** | **4 of 6** | **3 of 6** |
| Orders delivered | 50 of 51 | 49 of 51 | 48 of 51 |
| Average spend | $176.83 | $211.17 | $216.50 |
| Refused or failed tool calls | 1 | 28 | 16 |
| Bookkeeping rules broken | 0 | 0 | 0 |
| Average time | 0.2 s | 18 s | 21 s |
| Average tokens | 0 | 19,290 | 17,210 |

Each cell shows the verdict, orders delivered and money spent.

## What the runs show

- **The AI lost orders by planning purchases badly, not by breaking rules.** Each of the five partly recovered AI runs lost exactly one order. Every time it was a backpack order, and the replacement stock was bought too late or from the slower supplier.
- **The safeguards worked.** Agents attempted 44 tool calls that were refused or failed. None left the books wrong.
- **Separate roles cut some mistakes.** The single agent guessed the number of a purchase that did not exist 11 times; the team never did. That did not make the team's recoveries better.
- **AI is still needed for one thing here:** turning a disruption described in words into something the shop can simulate.

## Method

- Every run starts from the same shop: eight orders, two deliveries on the way, $826 in cash and a $450 recovery budget. Nothing is random except the model.
- All three use the same tools, the same bookkeeping rules and the same seven final checks. Code decides the outcome; what an agent claims is ignored.
- The single agent sees the full list of open work and gets the same total allowance for unproductive turns as the team.
- AI runs were made on the live app, with the models and limits visitors get. `gemini-3.5-flash-lite` is asked first; if it is busy, the next free model takes that decision. Each recorded decision names its model: 65 came from `gemini-3.5-flash-lite` and 68 from `gemini-3.1-flash-lite`.
- If the AI service stops answering, the app finishes with fixed rules. Those runs say nothing about the model, so they are repeated, and the number repeated is published.
- "Recovered" means all seven checks passed. "Partly recovered" means some orders were delivered but at least one check failed.

## Limits of this benchmark

- One run per approach and disruption. The model's answers vary, so a small difference between the two AI approaches is not evidence that one is better. For example, a later team run on the live app delivered only 6 of 8 orders after the supplier cancelled: Operations tried to receive the same delivery twice and never took in the second one.
- Times include queueing on Google's free tier.
- The fixed rules were written by people who knew these six disruptions. They cannot read a disruption described in words.
- Supplier cancellation can be solved completely: a test delivers all eight orders for $379. Failing it is a planning mistake, not an impossible task.

## Check it yourself

Each published run is stored in [`evidence/runs`](evidence/runs) with every decision and tool call. `npm run replay` sends the recorded tool calls through a fresh shop and confirms the verdict without a model. `npm run benchmark -- --url <address>` measures a running copy.

Runs replaced during development, and why, are in [`evidence/superseded`](evidence/superseded).
