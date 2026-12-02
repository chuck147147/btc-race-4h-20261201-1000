import { runBars, type Bot } from './vendor/makefun-bars.ts';

// Confirmed-fill dip ladder. Indicators use only closed bars; orders fill next minute.
const P = {
  fast: 12,
  trend: 60,
  target: 0.004,
  stop: 0.003,
  maxAge: 120,
  lotCap: 8,
  lotQuote: 102,
  weightBps: 9000,
  drawdownBps: 900,
  recentBars: 120,
  recentDrop: 0.0065,
  addCostDrop: 0.003,
  stopCooldown: 120,
};

type Lot = { quantity: bigint; entryPrice: number; openedAt: number };

export function createStrategy(): Bot {
  const lots: Lot[] = [];
  const closes: number[] = [];
  const trendValues: number[] = [];
  let fastEma = 0;
  let trendEma = 0;
  let seen = 0;
  let lastEntryPrice = 0;
  let equityPeak = 0n;
  let stoppedForRun = false;
  let resumeAt = -1;
  let pending: { id: string; lotIndex: number; flatten: boolean } | null = null;

  return {
    onBatch(state, batch) {
      for (const fill of batch.fills) {
        if (fill.symbol !== 'CBBTC' || fill.status !== 'filled') continue;
        if (fill.side === 'buy') {
          lots.push({ quantity: BigInt(fill.qty), entryPrice: Number(fill.price), openedAt: batch.seq });
          lastEntryPrice = Number(fill.price);
        } else if (pending?.id === fill.client_id) {
          if (pending.flatten) lots.length = 0;
          else lots.splice(pending.lotIndex, 1);
          lastEntryPrice = 0;
        }
      }
      pending = null;

      const bar = batch.bars.find(item => item.symbol === 'CBBTC');
      if (!bar) return [];
      const close = Number(bar.c);
      fastEma = seen === 0 ? close : fastEma + 2 / (P.fast + 1) * (close - fastEma);
      trendEma = seen === 0 ? close : trendEma + 2 / (P.trend + 1) * (close - trendEma);
      trendValues.push(trendEma);
      if (trendValues.length > 25) trendValues.shift();
      closes.push(close);
      if (closes.length > P.recentBars) closes.shift();
      seen++;
      if (state.warmingUp) return [];

      if (state.equity > equityPeak) equityPeak = state.equity;
      if (equityPeak > 0n && state.equity * 10000n <= equityPeak * BigInt(10000 - P.drawdownBps)) {
        stoppedForRun = true;
      }
      const position = state.positions.get('CBBTC');
      if (stoppedForRun) {
        if (!position) return [];
        const id = state.clientId();
        pending = { id, lotIndex: 0, flatten: true };
        return [{ side: 'sell', symbol: 'CBBTC', qty: position.qty, client_id: id, max_slippage_bps: 10000 }];
      }

      const exitIndex = lots.findIndex(lot =>
        close / lot.entryPrice - 1 >= P.target ||
        close / lot.entryPrice - 1 <= -P.stop ||
        batch.seq - lot.openedAt >= P.maxAge,
      );
      const minimum = BigInt(state.hello.fees.min_notional_quote_units);
      if (exitIndex >= 0 && position) {
        if (close / lots[exitIndex]!.entryPrice - 1 <= -P.stop) resumeAt = batch.seq + P.stopCooldown;
        let quantity = lots[exitIndex]!.quantity;
        const flatten = state.value('CBBTC', quantity) < minimum || quantity >= position.qty;
        if (flatten) quantity = position.qty;
        const id = state.clientId();
        pending = { id, lotIndex: exitIndex, flatten };
        return [{ side: 'sell', symbol: 'CBBTC', qty: quantity, client_id: id, max_slippage_bps: 10000 }];
      }

      let averageEntry = 0;
      if (lots.length) {
        let quantity = 0n;
        let cost = 0n;
        for (const lot of lots) {
          quantity += lot.quantity;
          cost += lot.quantity * BigInt(lot.entryPrice);
        }
        averageEntry = Number(cost / quantity);
      }
      const recentHigh = Math.max(...closes);
      const lotQuote = BigInt(P.lotQuote) * 10n ** BigInt(state.hello.capital.quote_scale);
      const heldValue = state.value('CBBTC', position?.qty ?? 0n);
      const trendRising = trendValues.length >= 13 && trendEma >= trendValues[trendValues.length - 7]!;
      const canAdd = seen > P.fast && lots.length < P.lotCap &&
        close >= recentHigh * (1 - P.recentDrop) &&
        (lots.length === 0 || close >= averageEntry * (1 - P.addCostDrop)) &&
        batch.seq >= resumeAt && close < fastEma && close >= trendEma && trendRising &&
        (lastEntryPrice === 0 || close < lastEntryPrice) && lotQuote >= minimum && state.cash >= lotQuote &&
        heldValue + lotQuote <= state.equity * BigInt(Math.min(P.weightBps, state.hello.caps.max_weight_bps)) / 10000n;
      if (canAdd) return [{ side: 'buy', symbol: 'CBBTC', notional_quote_units: lotQuote, max_slippage_bps: 50 }];
      return [];
    },
  };
}

await runBars(createStrategy());
