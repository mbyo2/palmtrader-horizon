import { supabase } from "@/integrations/supabase/client";

/**
 * PriceService — THE single price pipeline for PalmCacia.
 *
 * Every surface (landing, markets, dashboard, trade panels) reads prices
 * through here so a symbol shows one price everywhere. Sources, in order:
 *  - US stocks: Alpaca market data → Finnhub → last cached row in
 *    `market_data` (with its real timestamp).
 *  - Crypto: CoinGecko → Alpaca market data.
 *  - LuSE: the `luse_listings` table (scraped exchange data, with its
 *    real `updated_at`).
 *
 * If no real source answers, the quote is `unavailable` with a null price.
 * This service NEVER invents a price: no hardcoded base prices, no random
 * walks, no demo fallbacks. Callers must render an honest unavailable
 * state instead of a number.
 */

export type AssetClass = "stock" | "crypto" | "luse";

export interface Quote {
  symbol: string;
  price: number | null;
  change24h: number | null;
  currency: string;
  source: string;
  asOf: number | null;
  unavailable: boolean;
}

export interface QuoteRequest {
  symbol: string;
  assetClass: AssetClass;
}

const unavailableQuote = (symbol: string, currency: string): Quote => ({
  symbol,
  price: null,
  change24h: null,
  currency,
  source: "unavailable",
  asOf: null,
  unavailable: true,
});

const currencyFor = (assetClass: AssetClass): string =>
  assetClass === "luse" ? "ZMW" : "USD";

/** "BTC", "BTC-USD", "BTC/USD", "BTC-USDT", "BTCUSDT" → "BTC" */
function cryptoBase(symbol: string): string {
  const s = symbol.toUpperCase().replace("/", "-");
  if (s.includes("-")) return s.split("-")[0];
  for (const q of ["USDT", "USD", "ZMW"]) {
    if (s.endsWith(q) && s.length > q.length) return s.slice(0, -q.length);
  }
  return s;
}

const COINGECKO_IDS: Record<string, string> = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  BNB: "binancecoin",
  XRP: "ripple",
  ADA: "cardano",
  DOGE: "dogecoin",
  USDT: "tether",
  USDC: "usd-coin",
  LTC: "litecoin",
  DOT: "polkadot",
  LINK: "chainlink",
};

async function stockQuote(symbol: string): Promise<Quote> {
  const sym = symbol.toUpperCase();

  // 1) Alpaca market data (sandbox IEX feed)
  try {
    const { data, error } = await supabase.functions.invoke("alpaca-market-data", {
      body: { action: "get_quote", symbol: sym },
    });
    if (!error && data && !data.error && typeof data.price === "number" && data.price > 0) {
      return {
        symbol: sym,
        price: data.price,
        change24h: typeof data.changePercent === "number" ? data.changePercent : null,
        currency: "USD",
        source: "alpaca",
        asOf: typeof data.timestamp === "number" ? data.timestamp : Date.now(),
        unavailable: false,
      };
    }
  } catch {
    /* fall through */
  }

  // 2) Finnhub
  try {
    const { data, error } = await supabase.functions.invoke("finnhub-websocket", {
      body: { action: "get_quote", symbol: sym },
    });
    const price = data?.price ?? data?.c;
    if (!error && data && !data.isDemo && typeof price === "number" && price > 0) {
      return {
        symbol: sym,
        price,
        change24h:
          typeof (data.changePercent ?? data.dp) === "number"
            ? (data.changePercent ?? data.dp)
            : null,
        currency: "USD",
        source: "finnhub",
        asOf: typeof data.timestamp === "number" ? data.timestamp : Date.now(),
        unavailable: false,
      };
    }
  } catch {
    /* fall through */
  }

  // 3) Last cached row — a real price with its real age, never a fresh fake.
  try {
    const { data: cached } = await supabase
      .from("market_data")
      .select("price, timestamp")
      .eq("symbol", sym)
      .order("timestamp", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (cached && typeof cached.price === "number" && cached.price > 0) {
      return {
        symbol: sym,
        price: cached.price,
        change24h: null,
        currency: "USD",
        source: "cache",
        asOf: typeof cached.timestamp === "number" ? cached.timestamp : null,
        unavailable: false,
      };
    }
  } catch {
    /* fall through */
  }

  return unavailableQuote(sym, "USD");
}

async function cryptoQuote(symbol: string): Promise<Quote> {
  const base = cryptoBase(symbol);

  // USDT/ZMW is an FX-style pair — CoinGecko prices Tether in kwacha.
  if (base === "USDT" && /ZMW/i.test(symbol)) {
    try {
      const res = await fetch(
        "https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=zmw&include_24hr_change=true"
      );
      if (res.ok) {
        const data = await res.json();
        const price = data?.tether?.zmw;
        if (typeof price === "number" && price > 0) {
          return {
            symbol,
            price,
            change24h:
              typeof data.tether.zmw_24h_change === "number"
                ? data.tether.zmw_24h_change
                : null,
            currency: "ZMW",
            source: "coingecko",
            asOf: Date.now(),
            unavailable: false,
          };
        }
      }
    } catch {
      /* fall through */
    }
    return unavailableQuote(symbol, "ZMW");
  }

  // 1) CoinGecko (the app's existing real crypto feed)
  const coinId = COINGECKO_IDS[base];
  if (coinId) {
    try {
      const res = await fetch(
        `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd&include_24hr_change=true`
      );
      if (res.ok) {
        const data = await res.json();
        const price = data?.[coinId]?.usd;
        if (typeof price === "number" && price > 0) {
          return {
            symbol,
            price,
            change24h:
              typeof data[coinId].usd_24h_change === "number"
                ? data[coinId].usd_24h_change
                : null,
            currency: "USD",
            source: "coingecko",
            asOf: Date.now(),
            unavailable: false,
          };
        }
      }
    } catch {
      /* fall through */
    }
  }

  // 2) Alpaca crypto quote
  try {
    const { data, error } = await supabase.functions.invoke("alpaca-market-data", {
      body: { action: "get_quote", symbol: `${base}/USD` },
    });
    if (!error && data && !data.error && typeof data.price === "number" && data.price > 0) {
      return {
        symbol,
        price: data.price,
        change24h: typeof data.changePercent === "number" ? data.changePercent : null,
        currency: "USD",
        source: "alpaca",
        asOf: typeof data.timestamp === "number" ? data.timestamp : Date.now(),
        unavailable: false,
      };
    }
  } catch {
    /* fall through */
  }

  return unavailableQuote(symbol, "USD");
}

async function luseQuote(symbol: string): Promise<Quote> {
  const sym = symbol.toUpperCase();
  try {
    const { data } = await supabase
      .from("luse_listings")
      .select("last_price, day_change_pct, currency, updated_at")
      .eq("symbol", sym)
      .eq("is_active", true)
      .maybeSingle();
    if (data && typeof data.last_price === "number" && data.last_price > 0) {
      return {
        symbol: sym,
        price: Number(data.last_price),
        change24h:
          data.day_change_pct !== null && data.day_change_pct !== undefined
            ? Number(data.day_change_pct)
            : null,
        currency: data.currency || "ZMW",
        source: "luse",
        asOf: data.updated_at ? new Date(data.updated_at).getTime() : null,
        unavailable: false,
      };
    }
  } catch {
    /* fall through */
  }
  return unavailableQuote(sym, "ZMW");
}

export async function fetchQuote(symbol: string, assetClass: AssetClass): Promise<Quote> {
  switch (assetClass) {
    case "crypto":
      return cryptoQuote(symbol);
    case "luse":
      return luseQuote(symbol);
    case "stock":
    default:
      return stockQuote(symbol);
  }
}

export async function fetchQuotes(requests: QuoteRequest[]): Promise<Quote[]> {
  return Promise.all(
    requests.map((r) => fetchQuote(r.symbol, r.assetClass).catch(() => unavailableQuote(r.symbol, currencyFor(r.assetClass))))
  );
}
