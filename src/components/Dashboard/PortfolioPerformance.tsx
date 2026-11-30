import { Link } from "react-router";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingDown, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { usePortfolio } from "@/hooks/usePortfolio";
import { AlpacaPaperService } from "@/services/AlpacaPaperService";
import {
  usePrimaryAccount,
  formatAccountMoney,
  accountLabel,
} from "@/hooks/usePrimaryAccount";

/**
 * Home dashboard — ONE coherent account state, top to bottom:
 *   total balance → balance chart → ONE primary action → positions → watchlist.
 *
 * Total balance and buying power both come from the user's primary
 * `trading_accounts` row via usePrimaryAccount (balance / available_balance
 * of the same row, in that account's currency). Positions are the legacy
 * `portfolio` rows valued through PriceService merged with live Alpaca
 * positions (via usePortfolio) — F-04: Alpaca holdings used to be invisible
 * here. The old version read ONLY the `portfolio` table, so a brand-new user — whose
 * $100,000 lives in their demo trading account, not in `portfolio` — saw 0.
 */

type ChartPeriod = "1D" | "1W" | "1M";

function BalanceChart({ balance, currency }: { balance: number; currency: string }) {
  // F-12: real balance history from the broker, with 1D/1W/1M spans. The
  // series comes from Alpaca's portfolio-history endpoint (via
  // AlpacaPaperService.getPortfolioHistory); until the account has history
  // the chart stays in its honest flat state — never a fabricated series.
  const [period, setPeriod] = useState<ChartPeriod>("1D");
  const [series, setSeries] = useState<number[] | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);

  useEffect(() => {
    let live = true;
    setLoadingHistory(true);
    AlpacaPaperService.getPortfolioHistory(period)
      .then((res) => {
        if (!live) return;
        const equity = res.history?.equity ?? [];
        setSeries(equity.length > 1 ? equity : null);
      })
      .catch(() => {
        if (live) setSeries(null);
      })
      .finally(() => {
        if (live) setLoadingHistory(false);
      });
    return () => {
      live = false;
    };
  }, [period]);

  const W = 720;
  const H = 120;
  const y = H / 2;

  const points = (() => {
    if (!series) return null;
    const min = Math.min(...series);
    const max = Math.max(...series);
    const span = max - min || 1;
    return series
      .map((v, i) => `${((i / (series.length - 1)) * W).toFixed(1)},${(H - 8 - ((v - min) / span) * (H - 16)).toFixed(1)}`)
      .join(" ");
  })();

  return (
    <div>
      <div className="flex gap-1 pb-2" role="tablist" aria-label="Balance history range">
        {(["1D", "1W", "1M"] as ChartPeriod[]).map((p) => (
          <button
            key={p}
            role="tab"
            aria-selected={period === p}
            onClick={() => setPeriod(p)}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
              period === p
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {p}
          </button>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-[120px] w-full"
        role="img"
        aria-label={`Balance chart (${period}) — balance is ${formatAccountMoney(balance, currency)}`}
        preserveAspectRatio="none"
      >
        {points ? (
          <polyline points={points} fill="none" stroke="hsl(var(--primary))" strokeWidth="2" />
        ) : (
          <>
            <line x1="0" y1={y} x2={W} y2={y} stroke="hsl(var(--primary))" strokeWidth="2" />
            <circle cx={W - 4} cy={y} r="4" fill="hsl(var(--primary))" />
          </>
        )}
      </svg>
      <p className="pt-1 text-xs text-muted-foreground">
        {loadingHistory
          ? "Loading your balance history…"
          : points
            ? `Balance history, ${period}.`
            : "Your balance history will appear here once you start trading."}
      </p>
    </div>
  );
}

export default function PortfolioPerformance() {
  const { user } = useAuth();
  const {
    account,
    totalBalance,
    buyingPower,
    currency,
    isDemo,
    isLoading: accountLoading,
    isError: accountError,
    refetch: refetchAccount,
  } = usePrimaryAccount();
  const { portfolio: positions, isPortfolioLoading, portfolioError, refetchPortfolio } = usePortfolio();

  const { data: watchlistSymbols = [], isLoading: watchlistLoading } = useQuery({
    queryKey: ["home-watchlist", user?.id],
    queryFn: async () => {
      if (!user) return [] as string[];
      const { data, error } = await supabase
        .from("watchlists")
        .select("symbol")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true });
      if (error) return [] as string[];
      return (data || []).map((w) => w.symbol);
    },
    enabled: !!user,
    staleTime: 60 * 1000,
  });

  /* ---- Loading: honest skeletons, no spinner / "..." states ---- */
  if (accountLoading) {
    return (
      <div className="space-y-6" aria-label="Loading your account">
        <div>
          <Skeleton className="h-4 w-44" />
          <Skeleton className="mt-2 h-10 w-56" />
          <Skeleton className="mt-2 h-4 w-64" />
        </div>
        <Skeleton className="h-[120px] w-full" />
        <Skeleton className="h-10 w-48" />
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </div>
    );
  }

  /* ---- Error: plain language + retry, never raw system text ---- */
  if (accountError || !account) {
    return (
      <div className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-base font-semibold text-foreground">We couldn't load your account</h2>
        <p className="pt-1 text-sm text-muted-foreground">
          Something went wrong while loading your balance. Please try again — your account and
          funds are not affected.
        </p>
        <Button className="mt-4" onClick={() => refetchAccount()}>
          Try again
        </Button>
      </div>
    );
  }

  const hasFunds = (buyingPower ?? 0) > 0 || (totalBalance ?? 0) > 0;
  const hasPositions = positions.length > 0;
  // Exactly ONE primary action for the whole home, chosen by account state.
  const primaryCta = !hasFunds
    ? { label: "Add funds", to: "/banking" }
    : hasPositions
      ? { label: "Trade", to: "/markets" }
      : { label: "Make your first trade", to: "/markets" };

  return (
    <div className="space-y-8">
      {/* (a) ONE total balance, from the primary trading account */}
      <section>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {accountLabel(account)} · {currency}
          {isDemo ? " · Paper trading — this is sandbox money, not real money" : ""}
        </p>
        <p className="pt-1 text-4xl font-bold tabular-nums text-foreground sm:text-5xl">
          {formatAccountMoney(totalBalance, currency)}
        </p>
        <p className="pt-2 text-sm text-muted-foreground">
          Available to trade (buying power):{" "}
          <span className="font-semibold tabular-nums text-foreground">
            {formatAccountMoney(buyingPower, currency)}
          </span>{" "}
          — from the same {isDemo ? "demo" : ""} account above.
        </p>

        {/* (b) Balance chart — clean flat state until history exists */}
        <div className="pt-4">
          <BalanceChart balance={totalBalance ?? 0} currency={currency} />
        </div>

        {/* (c) The single primary call to action */}
        <div className="pt-4">
          <Button asChild className="font-semibold">
            <Link to={primaryCta.to}>{primaryCta.label}</Link>
          </Button>
        </div>
      </section>

      {/* (d) Positions, valued via PriceService */}
      <section className="border-t border-border pt-6">
        <div className="flex items-baseline justify-between pb-3">
          <h2 className="text-base font-semibold text-foreground">Positions</h2>
          <Link to="/portfolio" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
            View portfolio
          </Link>
        </div>

        {isPortfolioLoading ? (
          <div className="space-y-2" aria-label="Loading positions">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : portfolioError ? (
          <div className="py-2">
            <p className="text-sm text-muted-foreground">
              We couldn't load your positions just now.
            </p>
            <Button variant="outline" size="sm" className="mt-2" onClick={() => refetchPortfolio()}>
              Try again
            </Button>
          </div>
        ) : !hasPositions ? (
          <p className="text-sm text-muted-foreground">
            You don't hold any positions yet.{" "}
            <Link to={primaryCta.to} className="font-medium text-foreground underline underline-offset-4">
              {primaryCta.label}
            </Link>{" "}
            to get started.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {positions.map((pos) => {
              const gain = pos.totalGainLoss;
              const pct = pos.gainLossPercentage;
              const gainPositive = (gain ?? 0) >= 0;
              return (
                <li key={pos.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="font-medium tabular-nums text-foreground">{pos.symbol}</p>
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {pos.shares.toLocaleString("en-US")} shares
                      {pos.currentPrice !== undefined
                        ? ` · ${formatAccountMoney(pos.currentPrice, currency)} each`
                        : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    {pos.priceUnavailable || pos.currentValue === undefined ? (
                      <p className="text-sm text-muted-foreground">Price unavailable right now</p>
                    ) : (
                      <>
                        <p className="font-medium tabular-nums text-foreground">
                          {formatAccountMoney(pos.currentValue, currency)}
                        </p>
                        <p
                          className={`flex items-center justify-end gap-1 text-xs tabular-nums ${
                            gainPositive ? "text-success" : "text-destructive"
                          }`}
                        >
                          {gainPositive ? (
                            <TrendingUp className="h-3.5 w-3.5" />
                          ) : (
                            <TrendingDown className="h-3.5 w-3.5" />
                          )}
                          {gain !== undefined
                            ? `${gainPositive ? "+" : ""}${formatAccountMoney(gain, currency)}`
                            : ""}
                          {pct !== undefined ? ` (${gainPositive ? "+" : ""}${pct.toFixed(2)}%)` : ""}
                        </p>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* (e) Watchlist */}
      <section className="border-t border-border pt-6">
        <div className="flex items-baseline justify-between pb-3">
          <h2 className="text-base font-semibold text-foreground">Watchlist</h2>
          <Link to="/watchlist" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
            View watchlist
          </Link>
        </div>
        {watchlistLoading ? (
          <Skeleton className="h-10 w-full" />
        ) : watchlistSymbols.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing here yet —{" "}
            <Link to="/markets" className="font-medium text-foreground underline underline-offset-4">
              star an asset in Markets
            </Link>{" "}
            to track it here.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {watchlistSymbols.map((symbol) => (
              <li key={symbol}>
                <Link
                  to="/watchlist"
                  className="inline-block rounded-full border border-border px-3 py-1 text-sm tabular-nums text-foreground hover:bg-muted"
                >
                  {symbol}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
