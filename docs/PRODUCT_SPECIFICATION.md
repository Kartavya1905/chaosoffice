# Product specification

**ChaosOffice: Break the business. Watch AI rebuild it.**

A controlled sandbox for testing autonomous AI workforces. You disrupt a small simulated shop; AI agents inspect it, coordinate, use real tools and try to recover; independent checks decide whether they did.

## Who it is for

Teams about to give AI agents authority over money, stock or suppliers, who first want to see how those agents behave when things go wrong.

## The core loop

1. The shop is healthy, with open customer orders.
2. You choose a disruption.
3. Agents recover the business with no further clicks.
4. A live feed shows decisions, handoffs, tool calls, errors and retries.
5. Deterministic checks give the final verdict: recovered, partly recovered or not recovered.

## Disruptions

| Disruption | What changes |
| --- | --- |
| Supplier cancellation | The main supplier closes and its open delivery is refunded |
| Demand surge | New customer orders arrive for one product |
| Inventory shortage | Units on the shelf are destroyed |
| Budget reduction | Recovery budget falls while stock is short |
| API timeout | A supplier's ordering service stops answering |
| Duplicate transaction | A supplier payment is charged twice |
| Custom | Free text is mapped to the disruptions above, never executed |

## Agents

Inventory, Procurement, Finance, Operations and Verification. Each has its own role, decision schema and tool permissions; all share one language model.

## Rules of the product

- Show decision summaries and evidence, never hidden model reasoning.
- Label rule-based behaviour as rule-based. It is never presented as AI.
- A failed or partial recovery is shown as failed or partial.
- Benchmarks are measured, never written in by hand.
- All transactions are simulated.
