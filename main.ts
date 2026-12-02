import { runBars, type Bot } from './vendor/makefun-bars.ts';

// Dip Ladder: add small tranches only on orderly pullbacks, then harvest each
// tranche independently. The ledger changes only after confirmed next-open fills.
const P = {
  emaSpan: 12,
  trendSpan: 60,
  entryDiscount: 0,
  addDiscount: 0,
  takeProfit: 0.004,
  stopLoss: 0.003,
  maxHolding: 41,
  maxLots: 8,
  tranche: 102,
  maxWeightBps: 9000,
  haltDrawdownBps: 900,
  guardLookback: 120,
  guardDrop: 0.005,
  addBlockDrop: 0.003,
  cooldown: 40,
};

type Lot = { qty: bigint; price: number; opened: number };

export function createStrategy(): Bot {
  const lots: Lot[] = [];
  let ema = 0;
  let trendEma = 0;
  const trendHistory: number[] = [];
  let observations = 0;
  let lastBuy = 0;
  let peak = 0n;
  let halted = false;
  let cooldownUntil = -1;
  let pending: { id: string; index: number; all: boolean } | null = null;
  const closes: number[] = [];

  return {
    onBatch(state, batch) {
      for (const fill of batch.fills) {
        if (fill.symbol !== 'CBBTC' || fill.status !== 'filled') continue;
        if (fill.side === 'buy') {
          lots.push({ qty: BigInt(fill.qty), price: Number(fill.price), opened: batch.seq });
          lastBuy = Number(fill.price);
        } else if (pending?.id === fill.client_id) {
          if (pending.all) lots.length = 0;
          else lots.splice(pending.index, 1);
          lastBuy = 0;
        }
      }
      pending = null;
      const bar = batch.bars.find(b => b.symbol === 'CBBTC');
      if (!bar) return [];
      const close = Number(bar.c);
      if (observations === 0) ema = close;
      ema += (2 / (P.emaSpan + 1)) * (close - ema);
      if (observations === 0) trendEma = close;
      trendEma += (2 / (P.trendSpan + 1)) * (close - trendEma);
      trendHistory.push(trendEma);
      if (trendHistory.length > 25) trendHistory.shift();
      observations++;
      closes.push(close);
      if (closes.length > P.guardLookback) closes.shift();
      if (state.warmingUp) return [];

      if (state.equity > peak) peak = state.equity;
      if (peak > 0n && state.equity * 10000n <= peak * BigInt(10000 - P.haltDrawdownBps)) halted = true;
      const held = state.positions.get('CBBTC');
      if (halted) {
        if (!held) return [];
        const id = state.clientId(); pending = { id, index: 0, all: true };
        return [{ side: 'sell', symbol: 'CBBTC', qty: held.qty, client_id: id, max_slippage_bps: 10000 }];
      }

      const index = lots.findIndex(l => close / l.price - 1 >= P.takeProfit || close / l.price - 1 <= -P.stopLoss || batch.seq - l.opened >= P.maxHolding);
      const minimum = BigInt(state.hello.fees.min_notional_quote_units);
      if (index >= 0 && held) {
        if (close / lots[index].price - 1 <= -P.stopLoss) cooldownUntil = batch.seq + P.cooldown;
        let qty = lots[index].qty;
        const all = state.value('CBBTC', qty) < minimum || qty >= held.qty;
        if (all) qty = held.qty;
        const id = state.clientId(); pending = { id, index, all };
        return [{ side: 'sell', symbol: 'CBBTC', qty, client_id: id, max_slippage_bps: 10000 }];
      }

      const tranche = BigInt(P.tranche) * 10n ** BigInt(state.hello.capital.quote_scale);
      const heldValue = state.value('CBBTC', held?.qty ?? 0n);
      const high = Math.max(...closes);
      let avgCost = 0;
      if (lots.length) {
        let q = 0n, v = 0n;
        for (const lot of lots) { q += lot.qty; v += lot.qty * BigInt(lot.price); }
        avgCost = Number(v / q);
      }
      if (observations > P.emaSpan && lots.length < P.maxLots && close >= high * (1 - P.guardDrop) &&
          (lots.length === 0 || close >= avgCost * (1 - P.addBlockDrop)) && batch.seq >= cooldownUntil &&
          close < ema * (1 - P.entryDiscount) && (lastBuy === 0 || close < lastBuy * (1 - P.addDiscount)) &&
          close >= trendEma && trendHistory.length >= 13 && trendEma >= trendHistory[trendHistory.length - 7]! &&
          tranche >= minimum && state.cash >= tranche &&
          heldValue + tranche <= state.equity * BigInt(Math.min(P.maxWeightBps, state.hello.caps.max_weight_bps)) / 10000n) {
        return [{ side: 'buy', symbol: 'CBBTC', notional_quote_units: tranche, max_slippage_bps: 50 }];
      }
      return [];
    },
  };
}

await runBars(createStrategy());
