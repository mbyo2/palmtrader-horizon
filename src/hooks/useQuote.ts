import { useQuery } from "@tanstack/react-query";
import {
  fetchQuote,
  fetchQuotes,
  type AssetClass,
  type Quote,
  type QuoteRequest,
} from "@/services/PriceService";

/**
 * React hooks over the single PriceService pipeline. Quotes refresh every
 * 60s; a quote that cannot be sourced comes back `unavailable` — render an
 * honest "Price unavailable" state, never a placeholder number.
 */

export function useQuote(symbol: string, assetClass: AssetClass) {
  return useQuery<Quote>({
    queryKey: ["quote", assetClass, symbol.toUpperCase()],
    queryFn: () => fetchQuote(symbol, assetClass),
    staleTime: 30_000,
    refetchInterval: 60_000,
    enabled: !!symbol,
  });
}

export function useQuotes(requests: QuoteRequest[]) {
  const key = requests.map((r) => `${r.assetClass}:${r.symbol.toUpperCase()}`).join("|");
  return useQuery<Quote[]>({
    queryKey: ["quotes", key],
    queryFn: () => fetchQuotes(requests),
    staleTime: 30_000,
    refetchInterval: 60_000,
    enabled: requests.length > 0,
  });
}
