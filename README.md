# Dip Ladder

[![btc-race-4h-20261201-1000](https://make.fun/badge/btc-race-4h-20261201-1000.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000)
[![rank](https://make.fun/badge/btc-race-4h-20261201-1000/chuck147147/btc-race-4h-20261201-1000/rank.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000)
[![reward](https://make.fun/badge/btc-race-4h-20261201-1000/chuck147147/btc-race-4h-20261201-1000/reward.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000)

A deterministic, long-only CBBTC/USDC dip ladder. It buys $102 tranches below a 12-bar EMA while price remains above a rising 60-bar EMA and within 0.65% of its 120-bar recent high. Each confirmed lot exits at +0.4%, −0.3%, or after 120 bars. Entries pause for 120 bars after a stop-loss, reducing re-entry during choppy periods. A 9% equity drawdown halt liquidates the position. Decisions use closed bars and confirmed next-open fills.

## Dev-window results

Official `grade-local` process-driver result, reproduced in two executions:

| Metric | Result |
|---|---:|
| Net PnL after fees and final liquidation | **+8.607806 USDC** |
| Filled trades | **106** |
| Maximum drawdown | **0.338%** |
| Quarter splits (official per_block) | **−1.085 / +2.674 / +2.569 / +4.450 USDC** |

## Split validation and limits

The previous configuration scored +1.459 USDC and had two negative quarters (−2.041 / +3.076 / −1.670 / +2.093 USDC). With the 120-bar post-stop-loss cooldown, the official per_block quarter splits are −1.085 / +2.674 / +2.569 / +4.450 USDC. The race window is unseen, so its PnL and trade count are unknown.


The SDK shim remains byte-for-byte vendored at `vendor/makefun-bars.ts`. Run with Node 22 using `node main.ts`.
