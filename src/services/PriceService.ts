/**
 * PriceService — the single price pipeline for trade surfaces.
 *
 * Every price a trade panel acts on comes from here. Sources are real
 * market data only (Alpaca quote, CoinGecko, the LuSE paper market, or —
 * in signed-out demo mode — the app's demo market engine). When no source
 * can produce a price, the quote comes back `unavailable` with
 * `price: null` and callers MUST block the order — a price is never
 * invented, hardcoded, or simulated into existence.
 */
import { supabase } from "@/integrations/supabase/client";
import { isDemoSync } from "@/services/demo/DemoBackend";
import { getCryptoPrice, getPairPrice, getPrice, getStockDef } from "@/services/demo/demoMarket";
import { resolveInstrument } from "@/services/venueRouting";
import { AlpacaPaperService } from "@/services/AlpacaPaperService";
import { LusePaperService } from "@/services/LusePaperService";

export type AssetClass = "stock" | "crypto" | "luse";

export interface Quote {
  symbol: string;
  price: number | null;
  change24h: number | null;
  currency: string;
  source: string;
  asOf: string;
  unavailable: boolean;
}

const COINGECKO_IDS: Record<string, string> = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  XRP: "ripple",
  ADA: "cardano",
  DOT: "polkadot",
  BNB: "binancecoin",
  DOGE: "dogecoin",
  LTC: "litecoin",
  LINK: "chainlink",
  AVAX: "avalanche-2",
  UNI: "uniswap",
};

function unavailable(symbol: string, currency: string, source: string): Quote {
  return {
    symbol,
    price: null,
    change24h: null,
    currency,
    source,
    asOf: new Date().toISOString(),
    unavailable: true,
  };
}

function ok(symbol: string, price: number, change24h: number | null, currency: string, source: string): Quote {
  return {
    symbol,
    price,
    change24h,
    currency,
    source,
    asOf: new Date().toISOString(),
    unavailable: false,
  };
}

/** Extract a usable price from an Alpaca quote payload (mid, else ask/bid/last). */
function alpacaQuotePrice(raw: any): number | null {
  const q = raw?.quote ?? raw;
  if (!q) return null;
  const ap = Number(q.ap ?? q.ask_price ?? 0);
  const bp = Number(q.bp ?? q.bid_price ?? 0);
  if (ap > 0 && bp > 0) return (ap + bp) / 2;
  if (ap > 0) return ap;
  if (bp > 0) return bp;
  const last = Number(q.lp ?? q.last_price ?? q.price ?? 0);
  return last > 0 ? last : null;
}

async function alpacaQuote(symbol: string, assetClass: AssetClass): Promise<Quote | null> {
  const resolved = resolveInstrument(symbol);
  const alpacaSymbol = assetClass === "crypto" ? `${resolved.base}USD` : resolved.alpacaSymbol ?? symbol;

  // 1) Alpaca broker sandbox quote (the execution venue's own price).
  try {
    const res = await AlpacaPaperService.getQuote(alpacaSymbol);
    const price = alpacaQuotePrice((res as any)?.quote ?? res);
    if (price) return ok(symbol, price, null, "USD", "alpaca");
  } catch {
    /* fall through */
  }

  // 2) Alpaca market-data edge function.
  try {
    const { data, error } = await supabase.functions.invoke("alpaca-market-data", {
      body: { action: "get_quote", symbol: alpacaSymbol },
    });
    if (!error && data && !data.error && Number(data.price) > 0) {
      return ok(symbol, Number(data.price), data.changePercent ?? data.change ?? null, "USD", "alpaca-market-data");
    }
  } catch {
    /* fall through */
  }

  return null;
}

async function coingeckoQuote(base: string): Promise<Quote | null> {
  const id = COINGECKO_IDS[base.toUpperCase()];
  if (!id) return null;
  try {
    const response = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd&include_24hr_change=true`
    );
    if (!response.ok) return null;
    const data = await response.json();
    const row = data?.[id];
    if (row && Number(row.usd) > 0) {
      return ok(base, Number(row.usd), row.usd_24h_change ?? null, "USD", "coingecko");
    }
  } catch {
    /* fall through */
  }
  return null;
}

export async function fetchQuote(symbol: string, assetClass: AssetClass): Promise<Quote> {
  const sym = (symbol || "").toUpperCase();
  const resolved = resolveInstrument(sym);
  const base = assetClass === "crypto" ? resolved.base : sym;

  // Signed-out demo mode: the demo market engine is the market.
  if (isDemoSync()) {
    try {
      if (assetClass === "crypto") {
        const pairId = resolved.pairId;
        const price = pairId ? getPairPrice(pairId) : getCryptoPrice(base);
        if (price > 0) return ok(sym, price, null, "USD", "demo-market");
      } else {
        const price = getPrice(sym);
        if (price > 0) return ok(sym, price, null, getStockDef(sym)?.currency ?? "USD", "demo-market");
      }
    } catch {
      /* fall through to unavailable */
    }
    return unavailable(sym, assetClass === "luse" ? "ZMW" : "USD", "demo-market");
  }

  if (assetClass === "luse") {
    try {
      const res = await LusePaperService.getQuote(sym);
      const price = Number(res.quote?.last_price ?? 0);
      if (price > 0) return ok(sym, price, res.quote?.day_change_pct ?? null, "ZMW", "luse-paper");
    } catch {
      /* fall through */
    }
    return unavailable(sym, "ZMW", "luse-paper");
  }

  if (assetClass === "crypto") {
    const fromAlpaca = await alpacaQuote(sym, "crypto");
    if (fromAlpaca) return fromAlpaca;
    const fromGecko = await coingeckoQuote(base);
    if (fromGecko) return fromGecko;
    return unavailable(sym, "USD", "alpaca");
  }

  // US stock
  const fromAlpaca = await alpacaQuote(sym, "stock");
  if (fromAlpaca) return fromAlpaca;
  return unavailable(sym, "USD", "alpaca");
}
