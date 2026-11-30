
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";

interface CryptoPrice {
  price: number;
  change: number;
  timestamp: number;
}

/**
 * Live crypto price for one CoinGecko id, or nothing.
 *
 * F-10: the old hook fell back to hardcoded prices (BTC $87,250, ETH
 * $1,946.85, …) and then random-walked them, so the Crypto page could show
 * a price ~45% above the real one as if it were live. There is no fallback
 * price any more: when CoinGecko does not answer, `price` stays null and
 * `error` is set, and callers render an honest unavailable state. The demo
 * engine branch is gone for the same reason — a signed-out visitor must see
 * the real price or no price, never the simulator's seed.
 */
export function useCryptoData(cryptoId: string) {
  const [price, setPrice] = useState<number | null>(null);
  const [change, setChange] = useState<number | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['cryptoPrice', cryptoId],
    queryFn: async () => {
      const response = await fetch(
        `https://api.coingecko.com/api/v3/simple/price?ids=${cryptoId}&vs_currencies=usd&include_24hr_change=true`
      );
      if (!response.ok) {
        throw new Error(`Price unavailable (CoinGecko ${response.status})`);
      }
      const data = await response.json();
      if (data[cryptoId]) {
        return {
          price: data[cryptoId].usd,
          change: data[cryptoId].usd_24h_change || 0,
          timestamp: Date.now()
        };
      }
      throw new Error(`No price available for ${cryptoId}`);
    },
    refetchInterval: 30000,
    staleTime: 15000,
    retry: 1,
    retryDelay: 2000,
  });

  useEffect(() => {
    if (data) {
      setPrice(data.price);
      setChange(data.change);
    }
  }, [data]);

  return {
    price,
    change,
    isLoading,
    error: error ? (error instanceof Error ? error.message : "Price unavailable") : null,
    lastUpdate: data?.timestamp
  };
}
