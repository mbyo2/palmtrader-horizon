import { useMemo } from "react";
import { Link } from "react-router";
import { useQuotes } from "@/hooks/useQuote";
import type { AssetClass, Quote } from "@/services/PriceService";
import { fmtChange, fmtPrice } from "./format";

const TICKER_ITEMS: { id: string; label: string; currency: "USD" | "ZMW"; assetClass: AssetClass }[] = [
  { id: "BTC-USDT", label: "BTC/USDT", currency: "USD", assetClass: "crypto" },
  { id: "ETH-USDT", label: "ETH/USDT", currency: "USD", assetClass: "crypto" },
  { id: "SOL-USDT", label: "SOL/USDT", currency: "USD", assetClass: "crypto" },
  { id: "BNB-USDT", label: "BNB/USDT", currency: "USD", assetClass: "crypto" },
  { id: "XRP-USDT", label: "XRP/USDT", currency: "USD", assetClass: "crypto" },
  { id: "AAPL", label: "AAPL", currency: "USD", assetClass: "stock" },
  { id: "NVDA", label: "NVDA", currency: "USD", assetClass: "stock" },
  { id: "TSLA", label: "TSLA", currency: "USD", assetClass: "stock" },
  { id: "ZCCM", label: "ZCCM", currency: "ZMW", assetClass: "luse" },
  { id: "ATEL", label: "ATEL", currency: "ZMW", assetClass: "luse" },
  { id: "USDT-ZMW", label: "USDT/ZMW", currency: "ZMW", assetClass: "crypto" },
];

/**
 * Slim live ticker strip, the way Binance/Coinbase run one under the header:
 * symbol, last price, 24h change as coloured text. All prices come from the
 * single PriceService pipeline; anything unsourced renders as unavailable
 * rather than as an invented number.
 */
const TickerStrip = () => {
  const requests = useMemo(
    () => TICKER_ITEMS.map((i) => ({ symbol: i.id, assetClass: i.assetClass })),
    []
  );
  const { data: quotes, isLoading } = useQuotes(requests);
  const byId = useMemo(() => {
    const map = new Map<string, Quote>();
    (quotes || []).forEach((q, idx) => map.set(TICKER_ITEMS[idx].id, q));
    return map;
  }, [quotes]);

  return (
    <div className="border-b border-border bg-background">
      <div className="mx-auto flex max-w-7xl items-center gap-6 overflow-x-auto px-4 py-2 scrollbar-hide sm:px-6 lg:px-8">
        {TICKER_ITEMS.map((item) => {
          const quote = byId.get(item.id);
          return (
            <Link
              key={item.id}
              to={`/trade/${item.id}`}
              className="flex items-baseline gap-2 whitespace-nowrap text-xs hover:opacity-80"
            >
              <span className="font-medium text-foreground">{item.label}</span>
              {isLoading && !quote ? (
                <span className="tabular-nums text-muted-foreground">—</span>
              ) : quote && !quote.unavailable && quote.price !== null ? (
                <>
                  <span className="tabular-nums text-muted-foreground">
                    {fmtPrice(quote.price, item.currency)}
                  </span>
                  {quote.change24h !== null && (
                    <span
                      className={`tabular-nums ${quote.change24h >= 0 ? "text-gain" : "text-loss"}`}
                    >
                      {fmtChange(quote.change24h)}
                    </span>
                  )}
                </>
              ) : (
                <span className="text-muted-foreground">Price unavailable</span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
};

export default TickerStrip;
