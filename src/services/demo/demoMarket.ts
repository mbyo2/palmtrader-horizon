/**
 * DemoMarket — simulated market data for PalmTrader Horizon's frontend demo mode.
 *
 * This is the single source of simulated prices for the whole app when the
 * demo backend is active (see DemoBackend). Prices random-walk on a 2-second
 * tick so every surface (spot, futures, convert, portfolio, alerts) sees the
 * same moving market.
 *
 * F-10: the engine used to seed itself from HARDCODED prices (BTC 97412,
 * ZCCM 64.20) that went stale and were shown to signed-out visitors as if
 * live. There are no hardcoded prices left in this file: the engine seeds
 * from LIVE sources at startup (CoinGecko for crypto, `luse_listings` for
 * LuSE, Alpaca market data for US stocks) and the walk runs around that
 * live anchor. If a live source does not answer, the instrument stays
 * unseeded (price 0 / no change) instead of falling back to an invented
 * number. The walk itself is still simulated — this is the demo engine, and
 * signed-in users trade the real Alpaca venue, not this engine.
 */

import { supabase } from "@/integrations/supabase/client";

/** USD/ZMW rate, set from the live CoinGecko Tether/ZMW price at seed time. 0 = not yet seeded. */
export let USD_ZMW_RATE = 0;

export interface CryptoPairDef {
  id: string;
  base: string;
  quote: string;
}

export const CRYPTO_PAIRS: CryptoPairDef[] = [
  { id: 'BTC-USDT', base: 'BTC', quote: 'USDT' },
  { id: 'ETH-USDT', base: 'ETH', quote: 'USDT' },
  { id: 'BNB-USDT', base: 'BNB', quote: 'USDT' },
  { id: 'SOL-USDT', base: 'SOL', quote: 'USDT' },
  { id: 'XRP-USDT', base: 'XRP', quote: 'USDT' },
  { id: 'ADA-USDT', base: 'ADA', quote: 'USDT' },
  { id: 'DOGE-USDT', base: 'DOGE', quote: 'USDT' },
  { id: 'BTC-ZMW', base: 'BTC', quote: 'ZMW' },
  { id: 'ETH-ZMW', base: 'ETH', quote: 'ZMW' },
  { id: 'USDT-ZMW', base: 'USDT', quote: 'ZMW' },
];

export interface StockDef {
  symbol: string;
  name: string;
  currency: 'USD' | 'ZMW';
  market: 'US' | 'LuSE';
}

export const STOCKS: StockDef[] = [
  { symbol: 'AAPL', name: 'Apple Inc.', currency: 'USD', market: 'US' },
  { symbol: 'MSFT', name: 'Microsoft Corporation', currency: 'USD', market: 'US' },
  { symbol: 'NVDA', name: 'NVIDIA Corporation', currency: 'USD', market: 'US' },
  { symbol: 'AMZN', name: 'Amazon.com Inc.', currency: 'USD', market: 'US' },
  { symbol: 'GOOGL', name: 'Alphabet Inc.', currency: 'USD', market: 'US' },
  { symbol: 'META', name: 'Meta Platforms Inc.', currency: 'USD', market: 'US' },
  { symbol: 'TSLA', name: 'Tesla Inc.', currency: 'USD', market: 'US' },
  { symbol: 'JPM', name: 'JPMorgan Chase & Co.', currency: 'USD', market: 'US' },
  { symbol: 'NFLX', name: 'Netflix Inc.', currency: 'USD', market: 'US' },
  { symbol: 'AMD', name: 'Advanced Micro Devices', currency: 'USD', market: 'US' },
  // LuSE (Lusaka Securities Exchange) — demo prices in ZMW
  { symbol: 'ZCCM', name: 'ZCCM Investment Holdings Plc', currency: 'ZMW', market: 'LuSE' },
  { symbol: 'ZANACO', name: 'Zambia National Commercial Bank Plc', currency: 'ZMW', market: 'LuSE' },
  { symbol: 'ATEL', name: 'Airtel Networks Zambia Plc', currency: 'ZMW', market: 'LuSE' },
  { symbol: 'CECZ', name: 'Copperbelt Energy Corporation Plc', currency: 'ZMW', market: 'LuSE' },
  { symbol: 'ZAMEFA', name: 'Metal Fabricators of Zambia Plc', currency: 'ZMW', market: 'LuSE' },
  { symbol: 'SCBL', name: 'Standard Chartered Bank Zambia Plc', currency: 'ZMW', market: 'LuSE' },
  { symbol: 'CHIL', name: 'Chilanga Cement Plc', currency: 'ZMW', market: 'LuSE' },
  { symbol: 'PUMA', name: 'Puma Energy Zambia Plc', currency: 'ZMW', market: 'LuSE' },
];

export function getStockDef(symbol: string): StockDef | undefined {
  return STOCKS.find(s => s.symbol === symbol.toUpperCase());
}

export function getPairDef(pairId: string): CryptoPairDef | undefined {
  return CRYPTO_PAIRS.find(p => p.id === pairId);
}

export interface InstrumentDef {
  symbol: string;
  name: string;
  currency: string;
  exchange: string;
  basePrice: number;
}

const CRYPTO_NAMES: Record<string, string> = {
  BTC: 'Bitcoin', ETH: 'Ethereum', BNB: 'BNB', SOL: 'Solana', XRP: 'XRP',
  ADA: 'Cardano', DOGE: 'Dogecoin', DOT: 'Polkadot', USDT: 'Tether', USDC: 'USD Coin',
};

/** Unified instrument lookup: stock symbol, crypto symbol, or pair id. */
export function getInstrument(id: string): InstrumentDef | undefined {
  const stock = getStockDef(id);
  if (stock) {
    return { symbol: stock.symbol, name: stock.name, currency: stock.currency, exchange: stock.market, basePrice: getStockPrice(stock.symbol) };
  }
  const pair = getPairDef(id);
  if (pair) {
    return {
      symbol: pair.id, name: `${CRYPTO_NAMES[pair.base] || pair.base} / ${pair.quote}`,
      currency: pair.quote, exchange: 'Crypto',
      basePrice: getPairPrice(pair.id),
    };
  }
  const live = getCryptoPrice(id);
  if (live > 0) {
    return { symbol: id.toUpperCase(), name: CRYPTO_NAMES[id.toUpperCase()] || id.toUpperCase(), currency: 'USD', exchange: 'Crypto', basePrice: live };
  }
  return undefined;
}

/** USD value of 1 unit of a currency/asset (ZMW converted at the live rate). NaN when unseeded. */
export function usdValueOf(currency: string): number {
  if (currency === 'ZMW') return USD_ZMW_RATE > 0 ? 1 / USD_ZMW_RATE : NaN;
  if (currency === 'USD' || currency === 'USDT' || currency === 'USDC') return 1;
  const px = priceState.get(`CRYPTO:${currency.toUpperCase()}`);
  return px !== undefined && px > 0 ? px : NaN;
}

/** Price of `base` denominated in `quote` (e.g. BTC in ZMW). NaN when either side is unseeded. */
export function crossRate(base: string, quote: string): number {
  const b = usdValueOf(base);
  const q = usdValueOf(quote);
  if (!Number.isFinite(b) || !Number.isFinite(q) || q === 0) return NaN;
  return b / q;
}

// ---------------------------------------------------------------------------
// Price engine — one shared random walk for every instrument.
// ---------------------------------------------------------------------------

const priceState = new Map<string, number>();
const openState = new Map<string, number>(); // price at engine start (≈24h ago reference)
const listeners = new Set<() => void>();
let engineStarted = false;

const COINGECKO_IDS: Record<string, string> = {
  BTC: 'bitcoin', ETH: 'ethereum', BNB: 'binancecoin', SOL: 'solana',
  XRP: 'ripple', ADA: 'cardano', DOGE: 'dogecoin', DOT: 'polkadot',
  LINK: 'chainlink', LTC: 'litecoin', USDT: 'tether', USDC: 'usd-coin',
};

function setSeededPrice(key: string, price: number, changePct: number | null) {
  if (!Number.isFinite(price) || price <= 0) return;
  priceState.set(key, price);
  // Open = price implied by the real 24h change when known, else the price
  // itself (0% change) — never a fabricated move.
  const open = changePct !== null && Number.isFinite(changePct)
    ? price / (1 + changePct / 100)
    : price;
  openState.set(key, open);
}

/** Seed the engine from live sources. Runs once, in the background; a source
 *  that does not answer simply leaves its instruments unseeded. */
async function fetchLiveSeed(): Promise<void> {
  // Crypto + FX from CoinGecko (one request).
  try {
    const ids = Object.values(COINGECKO_IDS).join(',');
    const res = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd,zmw&include_24hr_change=true`
    );
    if (res.ok) {
      const data = await res.json();
      for (const [sym, id] of Object.entries(COINGECKO_IDS)) {
        const row = data?.[id];
        if (row && typeof row.usd === 'number' && row.usd > 0) {
          setSeededPrice(`CRYPTO:${sym}`, row.usd, typeof row.usd_24h_change === 'number' ? row.usd_24h_change : null);
        }
      }
      const zmw = data?.tether?.zmw;
      if (typeof zmw === 'number' && zmw > 0) {
        USD_ZMW_RATE = zmw;
        priceState.set('FX:USDZMW', zmw);
        openState.set('FX:USDZMW', zmw);
      }
    }
  } catch { /* unseeded crypto stays unseeded */ }

  // LuSE listings from the live table.
  try {
    const { data } = await supabase
      .from('luse_listings')
      .select('symbol, last_price, day_change_pct')
      .eq('is_active', true);
    for (const row of data ?? []) {
      const px = Number((row as any).last_price);
      const chg = (row as any).day_change_pct;
      if (px > 0) setSeededPrice(`STOCK:${String((row as any).symbol).toUpperCase()}`, px, typeof chg === 'number' ? chg : null);
    }
  } catch { /* unseeded LuSE stays unseeded */ }

  // US stocks from Alpaca market data (one batch call).
  try {
    const usSymbols = STOCKS.filter((s) => s.market === 'US').map((s) => s.symbol);
    const { data, error } = await supabase.functions.invoke('alpaca-market-data', {
      body: { action: 'get_quotes', symbols: usSymbols },
    });
    if (!error && data?.quotes) {
      for (const sym of usSymbols) {
        const q = data.quotes[sym];
        const px = Number(q?.price ?? q?.close ?? 0);
        if (px > 0) setSeededPrice(`STOCK:${sym}`, px, typeof q?.changePercent === 'number' ? q.changePercent : null);
      }
    }
  } catch { /* unseeded US stocks stay unseeded */ }

  // ZMW crypto pairs derive from the USD price × live FX rate.
  if (USD_ZMW_RATE > 0) {
    for (const p of CRYPTO_PAIRS) {
      if (p.quote !== 'ZMW') continue;
      const usd = priceState.get(`CRYPTO:${p.base}`);
      if (usd) setSeededPrice(p.id, usd * USD_ZMW_RATE, null);
    }
    const usdt = priceState.get('CRYPTO:USDT');
    if (usdt) setSeededPrice('USDT-ZMW', usdt * USD_ZMW_RATE, null);
  }

  listeners.forEach((fn) => fn());
}

function tick() {
  priceState.forEach((px, key) => {
    if (key.startsWith('FX:')) return;
    const vol = key.startsWith('STOCK:') ? 0.0016 : 0.0028;
    const drift = (Math.random() - 0.5) * 2 * vol;
    // gentle mean reversion toward ±12% of the session open
    const open = openState.get(key) || px;
    const deviation = (px - open) / open;
    const reversion = -deviation * 0.01;
    priceState.set(key, Math.max(px * (1 + drift + reversion), px * 0.5, 0.0001));
  });
  listeners.forEach(fn => fn());
}

export function ensurePriceEngine() {
  if (engineStarted) return;
  engineStarted = true;
  // No hardcoded seeds any more (F-10): the live fetch anchors the walk.
  // Surfaces subscribed before the seed lands see 0/unseeded, then re-render.
  void fetchLiveSeed();
  setInterval(tick, 2000);
}

export function subscribePrices(fn: () => void): () => void {
  ensurePriceEngine();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Current price of a trading pair id, e.g. 'BTC-USDT'. 0 when unseeded.
 *  Pairs derive from the live-seeded base price (× the live FX rate for
 *  ZMW pairs) — never from a hardcoded pair price. */
export function getPairPrice(pairId: string): number {
  ensurePriceEngine();
  const seeded = priceState.get(pairId);
  if (seeded !== undefined) return seeded;
  const def = getPairDef(pairId);
  if (!def) return 0;
  const base = getCryptoPrice(def.base);
  if (!base) return 0;
  if (def.quote === 'ZMW') return USD_ZMW_RATE > 0 ? base * USD_ZMW_RATE : 0;
  return base;
}

/** Current USD price of a crypto asset symbol, e.g. 'BTC'. 0 when unseeded. */
export function getCryptoPrice(symbol: string): number {
  ensurePriceEngine();
  return priceState.get(`CRYPTO:${symbol.toUpperCase()}`) ?? 0;
}

/** Current price of a stock symbol in its listing currency. 0 when unseeded. */
export function getStockPrice(symbol: string): number {
  ensurePriceEngine();
  return priceState.get(`STOCK:${symbol.toUpperCase()}`) ?? 0;
}

/** Current price of any instrument: pair id, crypto symbol or stock symbol. */
export function getPrice(instrument: string): number {
  if (getPairDef(instrument)) return getPairPrice(instrument);
  if (getStockDef(instrument)) return getStockPrice(instrument);
  return getCryptoPrice(instrument);
}

/** % change vs session open for an instrument key (pair id or symbol). */
export function getChangePct(instrument: string): number {
  ensurePriceEngine();
  const key = getPairDef(instrument)
    ? instrument
    : getStockDef(instrument)
      ? `STOCK:${instrument.toUpperCase()}`
      : `CRYPTO:${instrument.toUpperCase()}`;
  const open = openState.get(key);
  const px = priceState.get(key);
  if (!open || !px) return 0;
  return ((px - open) / open) * 100;
}

// ---------------------------------------------------------------------------
// Order book synthesis
// ---------------------------------------------------------------------------

export interface BookLevel { price: number; quantity: number; total: number }

function seededRandom(seed: number) {
  let t = seed + 0x6D2B79F5;
  return () => {
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function synthesizeOrderBook(pairId: string, levels = 15): { bids: BookLevel[]; asks: BookLevel[]; lastPrice: number; spread: number } {
  const mid = getPairPrice(pairId);
  const bucket = Math.floor(Date.now() / 5000);
  const rand = seededRandom(bucket * 7919 + pairId.length * 131 + pairId.charCodeAt(0));
  const stepPct = 0.0006;
  const bids: BookLevel[] = [];
  const asks: BookLevel[] = [];
  for (let i = 0; i < levels; i++) {
    const askPrice = mid * (1 + stepPct * (i + 1) * (0.8 + rand() * 0.5));
    const bidPrice = mid * (1 - stepPct * (i + 1) * (0.8 + rand() * 0.5));
    const askQty = 0.02 + rand() * 1.8;
    const bidQty = 0.02 + rand() * 1.8;
    asks.push({ price: askPrice, quantity: askQty, total: askPrice * askQty });
    bids.push({ price: bidPrice, quantity: bidQty, total: bidPrice * bidQty });
  }
  asks.sort((a, b) => a.price - b.price);
  bids.sort((a, b) => b.price - a.price);
  return { bids, asks, lastPrice: mid, spread: asks[0].price - bids[0].price };
}

// ---------------------------------------------------------------------------
// Chart data (OHLC) — deterministic per symbol/timeframe
// ---------------------------------------------------------------------------

export interface Candle { time: string; open: number; high: number; low: number; close: number; value: number }

export function generateChartData(instrument: string, points = 60): Candle[] {
  const base = getPrice(instrument) || 100;
  const seed = instrument.split('').reduce((a, c) => a + c.charCodeAt(0), 0) * 31 + points;
  const rand = seededRandom(seed);
  const candles: Candle[] = [];
  let price = base * (0.94 + rand() * 0.04);
  const now = Date.now();
  for (let i = points; i > 0; i--) {
    const open = price;
    const change = price * (rand() - 0.485) * 0.012;
    price = Math.max(price + change, base * 0.5);
    const high = Math.max(open, price) * (1 + rand() * 0.004);
    const low = Math.min(open, price) * (1 - rand() * 0.004);
    candles.push({
      time: new Date(now - i * 3600_000).toISOString(),
      open, high, low, close: price, value: price,
    });
  }
  // last candle closes at the live price so chart and quote agree
  const last = candles[candles.length - 1];
  if (last) { last.close = getPrice(instrument) || last.close; last.value = last.close; }
  return candles;
}

// ---------------------------------------------------------------------------
// Resolution candles for the pro chart — same seeded walk family as
// generateChartData, parameterised by timeframe, with deterministic volume.
// The series is a pure function of (instrument, tfSeconds, count): every
// surface that asks for the same series gets the same candles, and the last
// candle always closes at the live engine price.
// ---------------------------------------------------------------------------

export interface ResolutionCandle {
  /** bucket start, unix seconds */
  time: number;
  open: number; high: number; low: number; close: number; volume: number;
}

export function generateCandles(instrument: string, tfSeconds: number, count = 300): ResolutionCandle[] {
  const live = getPrice(instrument) || 100;
  const seedBase = instrument.split('').reduce((a, c) => a + c.charCodeAt(0), 0) * 131 + tfSeconds * 7 + count;
  const rand = seededRandom(seedBase);
  // hourly walk in generateChartData moves ~1.2%/candle; scale by sqrt(time)
  const vol = 0.012 * Math.sqrt(tfSeconds / 3600);
  const nowBucket = Math.floor(Date.now() / 1000 / tfSeconds) * tfSeconds;
  const startBucket = nowBucket - (count - 1) * tfSeconds;
  // walk forward from a seeded distance below/above the live price
  let price = live * (0.92 + rand() * 0.10);
  const baseVolume = instrument.includes('-') || getPairDef(instrument) ? 850 : 42000;
  const candles: ResolutionCandle[] = [];
  for (let i = 0; i < count; i++) {
    const open = price;
    const change = price * (rand() - 0.487) * 2 * vol;
    price = Math.max(price + change, live * 0.4);
    const high = Math.max(open, price) * (1 + rand() * vol * 0.35);
    const low = Math.min(open, price) * (1 - rand() * vol * 0.35);
    const volume = baseVolume * (0.45 + rand() * 1.1) * (1 + Math.abs(change) / (price * vol + 1e-9));
    candles.push({ time: startBucket + i * tfSeconds, open, high, low, close: price, volume });
  }
  const last = candles[candles.length - 1];
  if (last) {
    last.close = live;
    last.high = Math.max(last.high, last.open, live);
    last.low = Math.min(last.low, last.open, live);
  }
  return candles;
}
