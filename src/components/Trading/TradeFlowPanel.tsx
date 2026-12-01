import { useMemo, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Loader2,
  TrendingDown,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useAlpacaAccount } from "@/hooks/useAlpacaAccount";
import { useOrders } from "@/hooks/useOrders";
import { usePositions } from "@/hooks/usePositions";
import { fetchQuote, type AssetClass } from "@/services/PriceService";
import { AlpacaPaperService } from "@/services/AlpacaPaperService";
import { LusePaperService } from "@/services/LusePaperService";
import { SpotTradingService } from "@/services/SpotTradingService";
import { resolveInstrument } from "@/services/venueRouting";
import { isDemoSync } from "@/services/demo/DemoBackend";
import { loadDemoState, subscribeDemoState, walletBalance } from "@/services/demo/demoStore";
import { getStockDef } from "@/services/demo/demoMarket";
import { friendlyTradeError } from "@/lib/tradeErrors";

/**
 * TradeFlowPanel — the one buy/sell skeleton for stocks and crypto:
 *
 *   1. Amount-first entry (enter money, see the estimated quantity)
 *   2. A REVIEW screen itemising asset, amount, estimated quantity, unit
 *      price and every fee as its own line — before anything is placed
 *   3. Confirm → a clear success or failure state (plain language, never a
 *      raw API error, never a silent no-op)
 *   4. On success the holding is refreshed from the same positions source
 *      the Portfolio page reads.
 *
 * Execution routing (CEO execution rule): US stocks and exchange crypto go
 * through the Alpaca Sandbox API for real; LuSE shares go through the LuSE
 * paper market; signed-out demo mode uses the app's demo market. There is
 * NO silent simulation fallback — an Alpaca failure is an honest failure.
 */

export interface TradeFlowPanelProps {
  /** Base/display symbol, e.g. 'AAPL', 'BTC', 'ZCCM'. */
  symbol: string;
  assetName?: string;
  assetClass: AssetClass;
}

interface FeeLine {
  label: string;
  amount: number;
}

interface TradeResult {
  ok: boolean;
  side?: "buy" | "sell";
  quantity?: number;
  unitPrice?: number | null;
  priceIsEstimate?: boolean;
  gross?: number;
  fees?: FeeLine[];
  total?: number;
  status?: string;
  venueLabel?: string;
  message?: string;
}

/** LuSE fee schedule, mirrored from the luse-paper market's published rates
 *  (brokerage 1.5% min K10, SEC levy 0.025%, VAT 16% on brokerage, CSD K10).
 *  The result screen always shows the market's own returned figures. */
function luseFees(gross: number): FeeLine[] {
  const brokerage = Math.max(gross * 0.015, 10);
  const secLevy = gross * 0.00025;
  const vat = brokerage * 0.16;
  const csd = 10;
  return [
    { label: "Brokerage (1.5%, min K10)", amount: brokerage },
    { label: "SEC levy (0.025%)", amount: secLevy },
    { label: "VAT on brokerage (16%)", amount: vat },
    { label: "CSD fee", amount: csd },
  ];
}

const fmtMoney = (n: number, cs: string) =>
  `${cs}${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtQty = (n: number, assetClass: AssetClass) =>
  n.toLocaleString(undefined, { maximumFractionDigits: assetClass === "crypto" ? 8 : 6 });

type Step = "entry" | "review" | "result";

export default function TradeFlowPanel({ symbol, assetName, assetClass }: TradeFlowPanelProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const demo = isDemoSync();
  const resolved = useMemo(() => resolveInstrument(symbol), [symbol]);
  const isLuse = assetClass === "luse";
  const currencySymbol = isLuse ? "K" : "$";
  const alpacaVenue = !demo && resolved.venue === "alpaca";
  const localCryptoVenue = !demo && !alpacaVenue && assetClass === "crypto";

  const [step, setStep] = useState<Step>("entry");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [amountStr, setAmountStr] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [limitPriceStr, setLimitPriceStr] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<TradeResult | null>(null);

  // ---- Live price (single pipeline; unavailable blocks the order) ----
  const { data: quote, isLoading: quoteLoading } = useQuery({
    queryKey: ["trade-flow-quote", symbol, assetClass],
    queryFn: () => fetchQuote(symbol, assetClass),
    refetchInterval: 15000,
    staleTime: 10000,
  });
  const price = quote && !quote.unavailable ? quote.price : null;

  // ---- Balances & holdings ----
  const alpacaAccount = useAlpacaAccount(alpacaVenue);
  const { positions } = usePositions();
  const { createOrder } = useOrders();

  const symbolMatches = useMemo(
    () => new Set([symbol.toUpperCase(), resolved.base, resolved.alpacaSymbol].filter(Boolean) as string[]),
    [symbol, resolved.base, resolved.alpacaSymbol]
  );
  const alpacaOwned = useMemo(() => {
    const p = positions.find((pos) => symbolMatches.has(pos.symbol.toUpperCase()));
    return p ? Number(p.quantity) : 0;
  }, [positions, symbolMatches]);

  const { data: luseAccount } = useQuery({
    queryKey: ["luse-account"],
    queryFn: () => LusePaperService.getAccount(),
    enabled: isLuse && !demo,
    staleTime: 15000,
  });
  const { data: lusePositions } = useQuery({
    queryKey: ["luse-positions"],
    queryFn: () => LusePaperService.getPositions(),
    enabled: isLuse && !demo,
    staleTime: 15000,
  });
  const luseOwned = useMemo(() => {
    const p = (lusePositions?.positions ?? []).find((pos) => pos.symbol === symbol.toUpperCase());
    return p ? Number(p.shares) : 0;
  }, [lusePositions, symbol]);

  // Demo balances (signed-out demo market), kept live via the demo store.
  const demoCurrency = getStockDef(symbol)?.currency ?? (isLuse ? "ZMW" : "USD");
  const demoCash = useSyncExternalStore(
    subscribeDemoState,
    () => (demo ? loadDemoState().stockCash[demoCurrency] ?? 0 : 0)
  );
  const demoQuoteCash = useSyncExternalStore(
    subscribeDemoState,
    () => (demo && assetClass === "crypto" ? walletBalance("USDT", "spot").available : 0)
  );
  const demoOwned = useSyncExternalStore(
    subscribeDemoState,
    () => (demo && assetClass === "crypto" ? walletBalance(resolved.base, "spot").available : 0)
  );

  const availableCash = demo
    ? assetClass === "crypto"
      ? demoQuoteCash
      : demoCash
    : alpacaVenue
      ? alpacaAccount.buyingPower
      : isLuse
        ? Number(luseAccount?.account?.cash_balance ?? 0)
        : 0;
  const ownedQty = demo
    ? assetClass === "crypto"
      ? demoOwned
      : alpacaOwned
    : isLuse
      ? luseOwned
      : alpacaOwned;

  // ---- Amount maths ----
  const amount = parseFloat(amountStr) || 0;
  const limitPrice = parseFloat(limitPriceStr) || 0;
  const useLimit = advancedOpen && limitPrice > 0;
  const sizingPrice = useLimit ? limitPrice : price;
  const rawQty = sizingPrice && sizingPrice > 0 && amount > 0 ? amount / sizingPrice : 0;
  // Whole shares only: LuSE always; stocks on limit orders (Alpaca accepts
  // fractional quantities on market orders only).
  const wholeShares = isLuse || (useLimit && assetClass === "stock");
  const qty = wholeShares ? Math.floor(rawQty) : rawQty;
  const gross = useLimit || isLuse ? qty * (sizingPrice ?? 0) : amount;
  const fees: FeeLine[] = isLuse && !demo
    ? luseFees(gross)
    : assetClass === "crypto" && demo
      ? [{ label: "Trading fee (0.1%)", amount: gross * 0.001 }]
      : [
          { label: "Trading fee", amount: 0 },
          { label: "PalmCacia fee", amount: 0 },
        ];
  const feeTotal = fees.reduce((s, f) => s + f.amount, 0);
  // How fees settle: LuSE paper adds fees on top of a buy and deducts them
  // from a sale; the demo spot market deducts its 0.1% from what you
  // receive; Alpaca Sandbox charges no fees at all.
  const feesAddedToBuy = isLuse && !demo;
  const feesDeductedFromSell = (isLuse && !demo) || (assetClass === "crypto" && demo);
  const total = side === "buy" ? gross + (feesAddedToBuy ? feeTotal : 0) : gross;
  const netReceive = side === "sell" ? gross - (feesDeductedFromSell ? feeTotal : 0) : gross;

  const venueLabel = demo
    ? "PalmCacia demo market"
    : alpacaVenue
      ? "Alpaca Sandbox"
      : isLuse
        ? "LuSE — PalmCacia paper market"
        : "PalmCacia simulated market";

  // ---- Validation (always explained in the UI, never a silent disable) ----
  const accountNotLinked = alpacaVenue && alpacaAccount.linked === false;
  const validationMessage = (() => {
    if (quote && quote.unavailable) return null; // banner below covers it
    if (accountNotLinked)
      return "Your Alpaca sandbox account isn't linked yet. Complete your account setup before you can trade.";
    if (amount <= 0) return "Enter an amount to continue.";
    if (!isLuse && amount < 1) return `The minimum order is ${fmtMoney(1, currencySymbol)}.`;
    if (isLuse && qty < 1)
      return price ? `That amount buys less than 1 share at ${fmtMoney(price, currencySymbol)}. LuSE shares trade in whole shares — increase the amount.` : null;
    if (useLimit && assetClass === "stock" && qty < 1)
      return "That amount buys less than 1 whole share at your limit price. Increase the amount or use a market order for fractional shares.";
    if (side === "buy" && amount > availableCash && availableCash > 0)
      return `That's more than your available cash (${fmtMoney(availableCash, currencySymbol)}). Lower the amount.`;
    if (side === "buy" && availableCash <= 0 && !demo && !alpacaAccount.isLoading)
      return "You have no available cash in this account yet. Add funds before buying.";
    if (side === "sell" && ownedQty <= 0) return `You don't own any ${resolved.base} to sell.`;
    if (side === "sell" && price && amount > ownedQty * price)
      return `You only own ${fmtQty(ownedQty, assetClass)} ${resolved.base} (worth about ${fmtMoney(ownedQty * price, currencySymbol)}). Lower the amount.`;
    return null;
  })();
  const canReview =
    !!price && amount > 0 && !validationMessage && !accountNotLinked;

  const invalidateTrading = async () => {
    const keys: string[][] = [
      ["positions", user?.id ?? ""],
      ["orders", user?.id ?? ""],
      ["paperPositions"],
      ["paperOrders"],
      ["alpaca-paper-account"],
      ["cryptoPortfolio"],
      ["luse-account"],
      ["luse-positions"],
    ];
    await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };

  // ---- Execution ----
  const execute = async () => {
    if (!price || !user) return;
    setSubmitting(true);
    try {
      let res: TradeResult;

      if (demo) {
        if (assetClass === "crypto") {
          const pairId = resolved.pairId ?? `${resolved.base}-USDT`;
          const r = await SpotTradingService.placeOrder(
            user.id,
            pairId,
            side,
            useLimit ? "limit" : "market",
            Number(qty.toFixed(8)),
            useLimit ? limitPrice : undefined
          );
          if (!r.success) throw new Error(r.error || "Order failed");
          res = {
            ok: true, side,
            // The demo spot fee is taken from the asset received on a buy.
            quantity: side === "buy" && !useLimit ? qty * (1 - 0.001) : qty,
            unitPrice: sizingPrice, gross,
            fees, total: side === "buy" ? total : netReceive,
            status: useLimit ? "open" : "filled", venueLabel,
          };
        } else {
          const order = await createOrder({
            symbol,
            side,
            order_type: useLimit ? "limit" : "market",
            quantity: qty,
            limit_price: useLimit ? limitPrice : undefined,
            time_in_force: "day",
          });
          if (!order) throw new Error("Order failed");
          res = {
            ok: true, side, quantity: qty, unitPrice: sizingPrice, gross,
            fees, total: side === "buy" ? total : netReceive,
            status: (order as any).status ?? "filled", venueLabel,
          };
        }
      } else if (alpacaVenue && resolved.alpacaSymbol) {
        // Real execution on the Alpaca Sandbox API. A rejection throws and
        // becomes an honest failure below — never a simulated fill.
        const orderRes = await AlpacaPaperService.placeOrder({
          symbol: resolved.alpacaSymbol,
          ...(useLimit
            ? { qty: Number(qty.toFixed(assetClass === "crypto" ? 8 : 6)) }
            : { notional: Number(amount.toFixed(2)) }),
          side,
          type: useLimit ? "limit" : "market",
          time_in_force: assetClass === "crypto" ? "gtc" : "day",
          limit_price: useLimit ? limitPrice : undefined,
        });
        const o = orderRes.order ?? {};
        const filledPrice = o.filled_avg_price != null ? Number(o.filled_avg_price) : null;
        const orderQty = Number(o.qty ?? qty);
        const orderGross = filledPrice ? orderQty * filledPrice : gross;
        res = {
          ok: true,
          side,
          quantity: orderQty,
          unitPrice: filledPrice ?? sizingPrice,
          priceIsEstimate: !filledPrice,
          gross: orderGross,
          fees,
          total: side === "buy" ? orderGross : orderGross,
          status: String(o.status ?? "submitted"),
          venueLabel,
        };
      } else if (isLuse) {
        const placed = await LusePaperService.placeOrder({ symbol, side, shares: qty });
        const t = placed.trade;
        const actualFees: FeeLine[] = [
          { label: "Brokerage", amount: Number(t.brokerage_fee) },
          { label: "SEC levy", amount: Number(t.sec_levy) },
          { label: "VAT on brokerage", amount: Number(t.vat) },
          { label: "CSD fee", amount: Number(t.csd_fee) },
        ];
        res = {
          ok: true,
          side,
          quantity: Number(t.shares),
          unitPrice: Number(t.price),
          gross: Number(t.gross_amount),
          fees: actualFees,
          total: Number(t.net_amount),
          status: t.status,
          venueLabel,
        };
      } else if (localCryptoVenue) {
        // Non-Alpaca crypto bases stay on the sanctioned simulated market
        // (CEO carve-out) and are labelled as such.
        const pairId = resolved.pairId ?? `${resolved.base}-USDT`;
        const r = await SpotTradingService.placeOrder(
          user.id,
          pairId,
          side,
          "market",
          Number(qty.toFixed(8))
        );
        if (!r.success) throw new Error(r.error || "Order failed");
        res = {
          ok: true, side, quantity: qty, unitPrice: price, gross,
          fees, total: side === "buy" ? total : netReceive,
          status: "filled", venueLabel,
        };
      } else {
        throw new Error("Unsupported venue");
      }

      await invalidateTrading();
      setResult(res);
      setStep("result");
    } catch (err) {
      setResult({ ok: false, message: friendlyTradeError(err), venueLabel });
      setStep("result");
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setStep("entry");
    setResult(null);
    setAmountStr("");
    setLimitPriceStr("");
    setAdvancedOpen(false);
  };

  // ============================ RESULT ============================
  if (step === "result" && result) {
    return (
      <Card className="w-full">
        <CardContent className="pt-6">
          {result.ok ? (
            <div className="flex flex-col items-center text-center space-y-4 py-4">
              <CheckCircle2 className="h-16 w-16 text-primary" />
              <div>
                <h3 className="text-xl font-bold">
                  {result.side === "buy" ? "Bought" : "Sold"} {fmtQty(result.quantity ?? 0, assetClass)} {resolved.base}
                </h3>
                <p className="text-sm text-muted-foreground mt-1">
                  Order status: <span className="capitalize">{result.status}</span> · Venue: {result.venueLabel}
                </p>
              </div>
              <div className="w-full max-w-sm space-y-2 text-sm text-left">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Quantity</span>
                  <span className="font-medium">{fmtQty(result.quantity ?? 0, assetClass)} {resolved.base}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Price per {resolved.base}{result.priceIsEstimate ? " (estimated)" : ""}
                  </span>
                  <span className="font-medium">
                    {result.unitPrice ? fmtMoney(result.unitPrice, currencySymbol) : "—"}
                  </span>
                </div>
                {(result.fees ?? []).map((f) => (
                  <div key={f.label} className="flex justify-between">
                    <span className="text-muted-foreground">{f.label}</span>
                    <span className="font-medium">{fmtMoney(f.amount, currencySymbol)}</span>
                  </div>
                ))}
                <div className="h-px bg-border" />
                <div className="flex justify-between font-semibold">
                  <span>{result.side === "buy" ? "Total cost" : "Total received"}</span>
                  <span>{fmtMoney(result.total ?? result.gross ?? 0, currencySymbol)}</span>
                </div>
              </div>
              {result.priceIsEstimate && (
                <p className="text-xs text-muted-foreground max-w-sm">
                  Your order is working on {result.venueLabel}. The final fill price will show in your
                  order history once it fills.
                </p>
              )}
              <div className="flex gap-3 pt-2">
                <Button onClick={() => navigate("/portfolio")}>View in Portfolio</Button>
                <Button variant="outline" onClick={reset}>Trade again</Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center space-y-4 py-4">
              <XCircle className="h-16 w-16 text-red-500" />
              <div>
                <h3 className="text-xl font-bold">Order not placed</h3>
                <p className="text-sm text-muted-foreground mt-2 max-w-sm">{result.message}</p>
              </div>
              <div className="flex gap-3 pt-2">
                <Button onClick={() => setStep("review")}>Back to review</Button>
                <Button variant="outline" onClick={reset}>Start over</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  // ============================ REVIEW ============================
  if (step === "review") {
    return (
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="text-lg">Review your order</CardTitle>
          <p className="text-sm text-muted-foreground">
            Check every cost before you confirm. Nothing is placed until you tap Confirm.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-center">
            <div
              className={`flex items-center gap-2 px-5 py-2 rounded-full ${
                side === "buy" ? "bg-primary/10 text-primary" : "bg-red-500/10 text-red-600"
              }`}
            >
              {side === "buy" ? <TrendingUp className="h-5 w-5" /> : <TrendingDown className="h-5 w-5" />}
              <span className="font-bold uppercase">{side}</span>
              <span className="text-sm">{useLimit ? "Limit order" : "Market order"}</span>
            </div>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between py-1">
              <span className="text-muted-foreground">Asset</span>
              <span className="font-semibold">{resolved.base}{assetName ? ` — ${assetName}` : ""}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-muted-foreground">{side === "buy" ? "Amount to spend" : "Amount to sell"}</span>
              <span className="font-medium">{fmtMoney(amount, currencySymbol)}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-muted-foreground">Estimated quantity</span>
              <span className="font-medium">{fmtQty(qty, assetClass)} {resolved.base}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-muted-foreground">{useLimit ? "Limit price" : "Price per unit (live)"}</span>
              <span className="font-medium">{fmtMoney(sizingPrice ?? 0, currencySymbol)}</span>
            </div>
            <div className="h-px bg-border" />
            {fees.map((f) => (
              <div key={f.label} className="flex justify-between py-1">
                <span className="text-muted-foreground">{f.label}</span>
                <span className="font-medium">{fmtMoney(f.amount, currencySymbol)}</span>
              </div>
            ))}
            <div className="flex justify-between py-1">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-medium">{fmtMoney(gross, currencySymbol)}</span>
            </div>
            <div className="h-px bg-border" />
            <div className="flex justify-between py-1 text-base font-bold">
              <span>{side === "buy" ? "Total cost" : "You receive (estimated)"}</span>
              <span>{fmtMoney(side === "buy" ? total : netReceive, currencySymbol)}</span>
            </div>
          </div>

          {assetClass === "crypto" && demo && side === "buy" && (
            <p className="text-xs text-muted-foreground">
              The 0.1% trading fee is taken from the amount of {resolved.base} you receive.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {useLimit
              ? `This limit order only fills at ${fmtMoney(limitPrice, currencySymbol)} or better on ${venueLabel}.`
              : `Market order on ${venueLabel}. The final quantity and price are set by the live market when your order fills, so they may differ slightly from these estimates.`}
          </p>

          <div className="space-y-2">
            <Button
              className={`w-full h-12 text-base font-semibold ${
                side === "buy"
                  ? "bg-primary hover:bg-primary/90 text-primary-foreground"
                  : "bg-red-500 hover:bg-red-600 text-white"
              }`}
              disabled={submitting}
              onClick={execute}
            >
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Placing order…
                </>
              ) : (
                `Confirm ${side === "buy" ? "purchase" : "sale"}`
              )}
            </Button>
            <Button variant="outline" className="w-full h-12" disabled={submitting} onClick={() => setStep("entry")}>
              Back
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // ============================ ENTRY ============================
  return (
    <Card className="w-full">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">
          Trade {resolved.base}
          {assetName ? <span className="text-muted-foreground font-normal"> · {assetName}</span> : null}
        </CardTitle>
        <div className="flex items-center gap-2 pt-1">
          <Badge variant="secondary">Venue: {venueLabel}</Badge>
          {quote && !quote.unavailable && (
            <span className="text-xs text-muted-foreground">
              Price source: {quote.source} · updated {new Date(quote.asOf).toLocaleTimeString()}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Price state */}
        {quoteLoading && !quote ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Getting the live price…
          </div>
        ) : quote?.unavailable ? (
          <div className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-destructive" />
            <span>
              Live price unavailable right now, so trading {resolved.base} is paused. No price, no
              order — please try again in a moment.
            </span>
          </div>
        ) : (
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Current price</span>
            <span className="text-xl font-bold">
              {price ? fmtMoney(price, currencySymbol) : "—"}
              {quote?.change24h != null && (
                <span className={`ml-2 text-sm font-medium ${quote.change24h >= 0 ? "text-primary" : "text-red-500"}`}>
                  {quote.change24h >= 0 ? "+" : ""}{quote.change24h.toFixed(2)}%
                </span>
              )}
            </span>
          </div>
        )}

        {/* Side toggle */}
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant={side === "buy" ? "default" : "outline"}
            className={side === "buy" ? "bg-primary hover:bg-primary/90 text-primary-foreground h-11" : "h-11"}
            onClick={() => setSide("buy")}
          >
            <TrendingUp className="mr-2 h-4 w-4" /> Buy
          </Button>
          <Button
            variant={side === "sell" ? "default" : "outline"}
            className={side === "sell" ? "bg-red-500 hover:bg-red-600 text-white h-11" : "h-11"}
            onClick={() => setSide("sell")}
          >
            <TrendingDown className="mr-2 h-4 w-4" /> Sell
          </Button>
        </div>

        {/* Amount-first entry */}
        <div>
          <Label htmlFor="tf-amount" className="text-base font-semibold">
            Amount ({isLuse ? "ZMW" : "USD"})
          </Label>
          <div className="relative mt-1">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">{currencySymbol}</span>
            <Input
              id="tf-amount"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              placeholder="0.00"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              className="h-12 text-base pl-8"
            />
          </div>
          <div className="flex gap-2 mt-2">
            {[10, 50, 100, 500].map((v) => (
              <Button key={v} size="sm" variant="outline" onClick={() => setAmountStr(String(v))}>
                {currencySymbol}{v}
              </Button>
            ))}
            {side === "sell" && price && ownedQty > 0 && (
              <Button size="sm" variant="outline" onClick={() => setAmountStr((ownedQty * price).toFixed(2))}>
                Sell all
              </Button>
            )}
            {side === "buy" && availableCash > 0 && (
              <Button size="sm" variant="outline" onClick={() => setAmountStr(availableCash.toFixed(2))}>
                Max
              </Button>
            )}
          </div>
        </div>

        {/* Estimated quantity */}
        <div className="rounded-md bg-muted/50 p-3 space-y-1 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Estimated quantity</span>
            <span className="font-semibold">
              {price && amount > 0 ? `${fmtQty(qty, assetClass)} ${resolved.base}` : "—"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">{side === "buy" ? "Available cash" : `You own`}</span>
            <span className="font-medium">
              {side === "buy"
                ? fmtMoney(availableCash, currencySymbol)
                : `${fmtQty(ownedQty, assetClass)} ${resolved.base}`}
            </span>
          </div>
          {isLuse && amount > 0 && price ? (
            <p className="text-xs text-muted-foreground">
              LuSE shares trade in whole shares — your amount is rounded down to {qty} share{qty === 1 ? "" : "s"}.
            </p>
          ) : null}
          {useLimit && assetClass === "stock" && amount > 0 ? (
            <p className="text-xs text-muted-foreground">
              Limit orders trade in whole shares — your amount is rounded down to {qty} share{qty === 1 ? "" : "s"}.
            </p>
          ) : null}
        </div>

        {/* Advanced: limit orders (market stays the beginner default) */}
        {!isLuse && (
          <div>
            <button
              type="button"
              className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
              onClick={() => setAdvancedOpen((o) => !o)}
            >
              <ChevronDown className={`h-4 w-4 transition-transform ${advancedOpen ? "rotate-180" : ""}`} />
              Advanced — limit order
            </button>
            {advancedOpen && (
              <div className="mt-2">
                <Label htmlFor="tf-limit">Limit price ({isLuse ? "ZMW" : "USD"})</Label>
                <div className="relative mt-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">{currencySymbol}</span>
                  <Input
                    id="tf-limit"
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    placeholder={price ? price.toFixed(2) : "0.00"}
                    value={limitPriceStr}
                    onChange={(e) => setLimitPriceStr(e.target.value)}
                    className="h-11 pl-8"
                  />
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Leave empty to use a market order at the live price.
                </p>
              </div>
            )}
          </div>
        )}

        {validationMessage && amount > 0 && (
          <p className="text-sm text-destructive">{validationMessage}</p>
        )}
        {accountNotLinked && (
          <p className="text-sm text-destructive">
            Your Alpaca sandbox account isn't linked yet. Complete your account setup before you can trade.
          </p>
        )}

        <Button
          className="w-full h-12 text-base font-semibold"
          disabled={!canReview}
          onClick={() => setStep("review")}
        >
          Review {side === "buy" ? "purchase" : "sale"}
        </Button>
        {!canReview && (
          <p className="text-xs text-muted-foreground text-center">
            {quote?.unavailable
              ? "Trading is paused until a live price is available."
              : validationMessage ?? "Enter an amount to review your order."}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
