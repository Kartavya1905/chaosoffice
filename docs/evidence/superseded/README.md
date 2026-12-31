# Superseded runs

## `before-timing-facts`: the first published benchmark

Eighteen complete runs from 31 December 2026: fixed rules 5 of 6, one agent 4 of 6, AI team 3 of 6. They were replaced because the agents were missing facts they needed, such as the hour by which stock had to arrive. [BENCHMARKS.md](../../BENCHMARKS.md) lists every change. All 18 runs were then repeated.

## Earlier attempts

These runs are not in the published table. They were made before two changes, and every AI run was then repeated from the beginning.

| Run | Result | Why it was replaced |
| --- | --- | --- |
| Supplier cancellation, single agent | 0 of 8 orders | The single agent was told only "decide the next recovery step", while the team was told what work was outstanding. It also stopped after two unproductive turns. It now gets the same work list and four such turns. |
| Supplier cancellation, AI team | 7 of 8 orders | Replies had no length limit, and one model call looped until it timed out. Replies are now capped. |
| Supplier cancellation, AI team, local model | 7 of 8 orders, 11 min | Made with `qwen2.5:7b` on a laptop processor before the prompts were clarified. The published runs use the model visitors get. |
| Supplier cancellation, single agent, local model | 5 of 8 orders, 13 min | As above. |

The prompts were clarified after a live run stopped at 4 of 8 orders: the Operations agent was waiting for time to pass, not knowing that receiving a delivery is what moves time forward. Agents may now also have two unproductive turns before they are passed over, and the single agent gets the same total.
