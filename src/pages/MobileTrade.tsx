import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, TrendingUp, TrendingDown } from "lucide-react";
import { TradingErrorBoundary } from "@/components/ErrorBoundary/TradingErrorBoundary";
import TradeFlowPanel from "@/components/Trading/TradeFlowPanel";
import ProChart from "@/components/Trading/ProChart";
import { getInstrument, getPairDef, getStockDef } from "@/services/demo/demoMarket";
import { resolveInstrument } from "@/services/venueRouting";
import { fetchQuote, type AssetClass } from "@/services/PriceService";
import { isDemoSync } from "@/services/demo/DemoBackend";
import { DEMO_USER_ID, subscribeDemoState, walletBalance } from "@/services/demo/demoStore";
import { DemoSpot } from "@/services/demo/demoExchange";
import type { SpotOrder } from "@/services/SpotTradingService";
import { useOrders } from "@/hooks/useOrders";
import { usePositions } from "@/hooks/usePositions";
import { toast } from "sonner";
import WatchlistButton from "@/components/WatchlistButton";

/**
 * Trade page for /trade/:symbol — works on every viewport.
 *
 * Buying and selling run through TradeFlowPanel: amount-first entry, a
 * mandatory itemised review screen, then a clear success/failure state.
 * Prices come from the single PriceService pipeline; when no live price
 * is available the header says so and the panel blocks the order rather
 * than inventing a price. Positions/orders below read the same sources
 * the Portfolio page uses (usePositions / useOrders).
 */
const MobileTrade = () => {
  const { symbol: rawSymbol } = useParams<{ symbol: string }>();
  const navigate = useNavigate();
  const symbol = (rawSymbol || "").toUpperCase();
  const instrument = getInstrument(symbol);
  const { orders, cancelOrder } = useOrders();
  const { positions } = usePositions();

  const stockDef = symbol ? getStockDef(symbol) : undefined;
  const assetClass: AssetClass = stockDef
    ? stockDef.market === "LuSE"
      ? "luse"
      : "stock"
    : "crypto";

  const { data: quote } = useQuery({
    queryKey: ["trade-page-quote", symbol, assetClass],
    queryFn: () => fetchQuote(symbol, assetClass),
    enabled: !!symbol && !!instrument,
    refetchInterval: 15000,
    staleTime: 10000,
  });

  // Demo crypto instruments have no stock position/order book — their
  // holdings live in the demo spot wallet and their orders in DemoSpot.
  const pairId = !stockDef && symbol
    ? (getPairDef(symbol)
        ? symbol
        : getPairDef(`${symbol}-USDT`)
          ? `${symbol}-USDT`
          : getPairDef(`${symbol}-ZMW`)
            ? `${symbol}-ZMW`
            : null)
    : null;
  const isCryptoDemo = isDemoSync() && !!instrument && !stockDef && !!pairId;
  const [spotOrders, setSpotOrders] = useState<SpotOrder[]>([]);
  const [baseHolding, setBaseHolding] = useState(0);

  useEffect(() => {
    if (!isCryptoDemo || !pairId) {
      setSpotOrders([]);
      setBaseHolding(0);
      return;
    }
    const read = () => {
      const pair = getPairDef(pairId);
      setSpotOrders(DemoSpot.getOrderHistory(DEMO_USER_ID, 50).filter((o) => o.pair_id === pairId));
      if (pair) {
        const w = walletBalance(pair.base, "spot");
        setBaseHolding(w.available + w.locked);
      }
    };
    read();
    return subscribeDemoState(read);
  }, [isCryptoDemo, pairId]);

  if (!symbol) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">No symbol provided</p>
      </div>
    );
  }

  if (!instrument) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-lg font-semibold">{symbol} is not available</p>
        <p className="text-muted-foreground max-w-md">
          This symbol is not part of the tradable catalogue. Browse the markets to find tradable US, LuSE and crypto instruments.
        </p>
        <Button onClick={() => navigate("/markets")}>Browse markets</Button>
      </div>
    );
  }

  const priceAvailable = !!quote && !quote.unavailable && quote.price != null;
  const displayPrice = priceAvailable ? quote.price : null;
  const changePct = quote?.change24h ?? null;
  const isUp = (changePct ?? 0) >= 0;
  // Signed-in Alpaca positions/orders are recorded under the Alpaca symbol
  // ('BTCUSD') or bare base ('BTC'), not the pair id shown in the URL.
  const resolved = resolveInstrument(symbol);
  const symbolMatches = new Set(
    [symbol, resolved.base, resolved.alpacaSymbol].filter(Boolean) as string[],
  );
  const symbolOrders = orders.filter(o => symbolMatches.has(o.symbol));
  const position = positions.find(p => symbolMatches.has(p.symbol));
  const currencySymbol = instrument.currency === "ZMW" || assetClass === "luse" ? "K" : "$";

  return (
    <TradingErrorBoundary>
      <div className="container mx-auto px-4 py-4 max-w-5xl">
        <div className="flex items-center gap-2 mb-4">
          <Button variant="ghost" size="icon" className="h-10 w-10" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold">{symbol}</h1>
              <Badge variant="outline">{instrument.exchange}</Badge>
              <WatchlistButton symbol={symbol} />
            </div>
            <p className="text-sm text-muted-foreground">{instrument.name}</p>
          </div>
          <div className="text-right">
            {displayPrice != null ? (
              <>
                <div className="text-4xl font-bold tracking-tight">
                  {currencySymbol}{displayPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                {changePct != null && (
                  <div className={`flex items-center justify-end gap-1 text-sm font-medium ${isUp ? "text-gain" : "text-loss"}`}>
                    {isUp ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                    {isUp ? "+" : ""}{changePct.toFixed(2)}% (24h)
                  </div>
                )}
              </>
            ) : (
              <div className="text-base font-medium text-muted-foreground">Live price unavailable</div>
            )}
          </div>
        </div>

        <TradeFlowPanel
          key={symbol}
          symbol={resolved.base}
          assetName={instrument.name}
          assetClass={assetClass}
        />

        <Card className="mt-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{symbol} Chart</CardTitle>
          </CardHeader>
          <CardContent className="p-2 sm:p-4">
            <ProChart instrument={symbol} height={380} />
          </CardContent>
        </Card>

        <div className="grid md:grid-cols-2 gap-4 mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Your position</CardTitle>
            </CardHeader>
            <CardContent>
              {isCryptoDemo ? (
                baseHolding > 0 ? (
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <div className="text-muted-foreground">Amount</div>
                      <div className="font-medium">{baseHolding.toLocaleString(undefined, { maximumFractionDigits: 6 })}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Wallet</div>
                      <div className="font-medium">Spot</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Market value</div>
                      <div className="font-medium">{displayPrice != null ? `${currencySymbol}${(baseHolding * displayPrice).toLocaleString(undefined, { maximumFractionDigits: 2 })}` : "—"}</div>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">You don't own {symbol} yet. Place a buy order above to open a position.</p>
                )
              ) : position ? (
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <div className="text-muted-foreground">Shares</div>
                    <div className="font-medium">{position.quantity.toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Avg. cost</div>
                    <div className="font-medium">{currencySymbol}{position.average_cost.toFixed(2)}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Market value</div>
                    <div className="font-medium">{displayPrice != null ? `${currencySymbol}${(position.quantity * displayPrice).toLocaleString(undefined, { maximumFractionDigits: 2 })}` : "—"}</div>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">You don't own {symbol} yet. Place a buy order above to open a position.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Orders for {symbol} ({isCryptoDemo ? spotOrders.length : symbolOrders.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {isCryptoDemo ? (
                spotOrders.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No orders for {symbol} yet.</p>
                ) : (
                  <div className="space-y-2">
                    {spotOrders.slice(0, 8).map(o => (
                      <div key={o.id} className="flex items-center justify-between text-sm p-2 rounded-lg bg-muted/50">
                        <span>
                          <Badge variant={o.side === "buy" ? "default" : "destructive"} className="mr-2">{o.side.toUpperCase()}</Badge>
                          {o.quantity} @ {o.average_fill_price ? `${currencySymbol}${o.average_fill_price.toFixed(2)}` : o.price ? `${currencySymbol}${o.price.toFixed(2)}` : "market"}
                        </span>
                        <span className="flex items-center gap-2">
                          <Badge variant="outline">{o.status}</Badge>
                          {(o.status === "open" || o.status === "partially_filled") && (
                            <Button size="sm" variant="ghost" onClick={() => {
                              const r = DemoSpot.cancelOrder(o.id);
                              if (r.success) toast.success("Order cancelled");
                              else toast.error(r.error || "Failed to cancel order");
                            }}>Cancel</Button>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )
              ) : symbolOrders.length === 0 ? (
                <p className="text-sm text-muted-foreground">No orders for {symbol} yet.</p>
              ) : (
                <div className="space-y-2">
                  {symbolOrders.slice(0, 8).map(o => (
                    <div key={o.id} className="flex items-center justify-between text-sm p-2 rounded-lg bg-muted/50">
                      <span>
                        <Badge variant={o.side === "buy" ? "default" : "destructive"} className="mr-2">{o.side.toUpperCase()}</Badge>
                        {o.quantity} @ {o.average_fill_price ? `${currencySymbol}${o.average_fill_price.toFixed(2)}` : o.limit_price ? `${currencySymbol}${o.limit_price.toFixed(2)}` : "market"}
                      </span>
                      <span className="flex items-center gap-2">
                        <Badge variant="outline">{o.status}</Badge>
                        {o.status === "pending" && (
                          <Button size="sm" variant="ghost" onClick={() => cancelOrder(o.id)}>Cancel</Button>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </TradingErrorBoundary>
  );
};

export default MobileTrade;
