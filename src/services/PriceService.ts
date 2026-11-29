import { MarketDataService } from "./MarketDataService";

/**
 * PriceService — the single price contract for valuing positions.
 *
 * Quote = { symbol, price, change24h, currency, source, asOf, unavailable }
 * - price is null (and unavailable is true) when no price could be obtained.
 *   Callers must render an honest "price unavailable" state in that case —
 *   never substitute a fabricated price.
 * - This implementation adapts the existing MarketDataService pipeline
 *   (Alpaca → Finnhub → last-known cached row) to the contract. If the
 *   dedicated price-pipeline workstream ships its own PriceService, it
 *   should replace this adapter wholesale — the exported contract is the
 *   same.
 */
export interface Quote {
  symbol: string;
  price: number | null;
  change24h: number | null;
  currency: string;
  source: string;
  asOf: string;
  unavailable: boolean;
}

function unavailableQuote(symbol: string): Quote {
  return {
    symbol,
    price: null,
    change24h: null,
    currency: "USD",
    source: "unavailable",
    asOf: new Date().toISOString(),
    unavailable: true,
  };
}

export async function fetchQuote(symbol: string): Promise<Quote> {
  try {
    const data = await MarketDataService.fetchLatestPrice(symbol);
    if (!data || !data.price || data.price <= 0) return unavailableQuote(symbol);
    return {
      symbol: data.symbol || symbol,
      price: data.price,
      change24h: data.changePercent ?? data.change ?? null,
      currency: "USD",
      source: data.source || "market-data",
      asOf: data.timestamp
        ? new Date(data.timestamp).toISOString()
        : new Date().toISOString(),
      unavailable: false,
    };
  } catch {
    return unavailableQuote(symbol);
  }
}

export async function fetchQuotes(symbols: string[]): Promise<Quote[]> {
  const unique = Array.from(new Set(symbols.map((s) => s.toUpperCase())));
  return Promise.all(unique.map((s) => fetchQuote(s)));
}

export const PriceService = { fetchQuote, fetchQuotes };
export default PriceService;
