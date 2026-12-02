# Dip Ladder

[![btc-race-4h-20261201-1000](https://make.fun/badge/btc-race-4h-20261201-1000.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000)
[![rank](https://make.fun/badge/btc-race-4h-20261201-1000/chuck147147/btc-race-4h-20261201-1000/rank.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000)
[![reward](https://make.fun/badge/btc-race-4h-20261201-1000/chuck147147/btc-race-4h-20261201-1000/reward.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000)

A deterministic CBBTC/USDC pullback bot for the `btc-race-4h-20261201-1000` competition. It buys up to eight $102 tranches when price dips below a fast EMA, but only while it remains above a rising 60-bar EMA and close to its recent high. Each lot has its own profit target, stop, and 41-bar time limit. It tracks confirmed next-open fills and uses integer quantities and quote amounts.

## Dev-window results

The 1,440-bar window was replayed locally by driving the bot over the kit bars through the process protocol. The throwaway replay implements the kit's next-open fill, 4 bps fee, 2 bps slippage, pool impact, and final liquidation rules. The official `grade-local` command was not run because the task forbids git commands; these figures are from the local fallback replay, not an official grade.

| Metric | Result |
|---|---:|
| Net PnL after fees and final liquidation | **+1.478 USDC** |
| Filled orders | **144** |
| Maximum drawdown | **0.555%** |
| Trades per 240 bars, extrapolated | **24** |
| Rejected orders | **0** |
| Sharpe | Not reported by the fallback replay |

The bot passes the dev profitability gate in the fallback replay. Its 144 dev fills project to 24 per 240 bars, above the 20-trade guardrail pace, and the dev drawdown is far below 25%. The unseen race window can have a different trade pace and result.

## Split validation and tuning

Each split starts with $1,000 cash, fresh indicators, and no position, and is liquidated at its own end. The selected settings were `emaSpan=12`, `trendSpan=60`, `entryDiscount=0`, `addDiscount=0`, `takeProfit=0.004`, `stopLoss=0.003`, `maxHolding=41`, `maxLots=8`, `tranche=102`, `maxWeightBps=9000`, `haltDrawdownBps=900`, `guardLookback=120`, `guardDrop=0.005`, `addBlockDrop=0.003`, and `cooldown=40`. Buy and sell slippage caps are 50 and 10,000 bps.

| Independent split | Net PnL (USDC) | Fills |
|---|---:|---:|
| First half, bars 0–719 | +0.373 | 27 |
| Second half, bars 720–1439 | +1.168 | 110 |
| Quarter 1, bars 0–359 | −2.039 | 12 |
| Quarter 2, bars 360–719 | +0.887 | 21 |
| Quarter 3, bars 720–1079 | −1.671 | 44 |
| Quarter 4, bars 1080–1439 | +3.196 | 52 |

Nearby values are not a single-point spike: with the 0.4% target and 0.3% stop, 40-, 41-, and 42-bar holding limits scored about +1.48, +1.48, and +0.85 USDC in the tuning replay. At a 41-bar limit, changing the target to 0.8% and stop to 0.6% scored +1.39 USDC. The quarter results show material regime sensitivity despite positive full-window and half-window results.

Two full-window fallback replays produced byte-identical reply logs (SHA-256 `2e7126c121652d50dd7050f44348cc2dfa6790979e8b72c166892e3e2498c1c4`).

The SDK shim is vendored unchanged under `vendor/`. Run with Node 22 using `node main.ts`.
