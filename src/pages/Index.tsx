import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Link, useNavigate } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { Skeleton } from "@/components/ui/skeleton";
import TickerStrip from "@/components/home/TickerStrip";
import PortfolioPerformance from "@/components/Dashboard/PortfolioPerformance";
import ProChart from "@/components/Trading/ProChart";

/**
 * Homepage — Robinhood-simple structure (CEO direction 2026-11-30) in the
 * Olymp Trade look (CEO order 2026-11-30, restyle 2026-12-01): one
 * headline, ONE primary CTA, clean simple hero, lots of breathing room.
 * No ticker tape, no multi-column stats grids, no dense market tables, no
 * movers panels, no exchange-style banners, no futures / order-book
 * language on the landing page. The markets live behind sign-up, on
 * /markets. Signed-in app keeps its dark theme.
 *
 * Hero is chart-forward in the Olymp Trade language: the live BTC/USD
 * terminal chart sits beside the headline (ProChart labels its data
 * source — "Demo market data" for visitors, "Live market data" once
 * signed in — so the chart never pretends to be what it is not).
 *
 * Imagery (F-09): one real Unsplash photograph of a real person — a
 * professional Black woman — verified with curl HEAD (200 image/jpeg).
 * Never AI-generated faces, never stock charts as imagery. The photo
 * stays on the landing, below the hero, so it does not compete with
 * the chart.
 */

const HERO_PHOTO =
  "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=1200&q=80&auto=format&fit=crop";

export default function Index() {
  const { session, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  // REGRESSION FIX (2026-12-01, found by the rendered check in the Olymp
  // Trade restyle): `useAuth` always exposes a user — the real session user,
  // or the synthetic demo user when there is no session (demo backend,
  // f5e9637) — so gating on `!!user` made the landing branch below
  // UNREACHABLE: every visitor landed straight in the demo home and the
  // CEO-directed landing (one headline, one CTA) never rendered. Gate on
  // the LIVE session instead; the demo home stays reachable on demand via
  // the quiet "Explore the demo" link on the landing.
  const isLoggedIn = !!session;
  const [showDemo, setShowDemo] = useState(false);

  if (authLoading) {
    // Honest skeleton that mirrors the home layout — no full-page spinner.
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8" aria-label="Loading">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="mt-6 h-4 w-44" />
        <Skeleton className="mt-2 h-10 w-56" />
        <Skeleton className="mt-4 h-[120px] w-full" />
        <Skeleton className="mt-4 h-10 w-48" />
      </div>
    );
  }

  if (!isLoggedIn && !showDemo) {
    return (
      <div className="min-h-screen bg-background">
        <Helmet>
          <title>PalmCacia — Trade US Stocks, Crypto & Zambian Markets</title>
          <meta
            name="description"
            content="PalmCacia is a trading app for US stocks, crypto and Lusaka Securities Exchange shares — priced in US dollars and Zambian kwacha."
          />
        </Helmet>
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Hero — chart-forward: one headline, one sub-line, one primary
              CTA beside the live terminal chart. */}
          <section className="grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1fr_1.1fr] lg:py-20">
            <div className="max-w-xl">
              <h1 className="text-4xl font-semibold leading-tight text-foreground sm:text-5xl">
                Trade crypto, US stocks and LuSE shares in{" "}
                <span className="aurora-text">one place</span>
              </h1>
              <p className="max-w-xl pt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
                Bitcoin and global crypto pairs, US-listed stocks and shares on
                the Lusaka Securities Exchange — priced in US dollars and
                Zambian kwacha, with live prices.
              </p>
              <div className="pt-8">
                <Button
                  onClick={() => navigate("/auth?mode=signup")}
                  className="aurora-gradient font-semibold"
                  size="lg"
                >
                  Create account
                </Button>
              </div>
              <p className="pt-4 text-sm text-muted-foreground">
                Already have an account?{" "}
                <Link to="/auth" className="text-foreground underline underline-offset-4">
                  Sign in
                </Link>
              </p>
              <p className="pt-2 text-sm text-muted-foreground">
                <button
                  type="button"
                  onClick={() => setShowDemo(true)}
                  className="text-foreground underline underline-offset-4"
                >
                  Explore the demo
                </button>{" "}
                — $100,000 in sandbox money, no sign-up.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-3 sm:p-4">
              <div className="flex items-baseline justify-between px-1 pb-3">
                <h2 className="text-sm font-semibold text-foreground">BTC / USD</h2>
                <span className="text-xs text-muted-foreground">Live chart — trade it after sign-up</span>
              </div>
              <ProChart instrument="BTCUSD" height={340} />
            </div>
          </section>

          {/* Real people — the Unsplash photo, below the hero */}
          <section className="pb-12">
            <figure>
              <img
                src={HERO_PHOTO}
                alt="A professional woman smiling"
                className="w-full rounded-2xl object-cover"
                loading="lazy"
              />
              <figcaption className="pt-2 text-xs text-muted-foreground">
                Photo: Unsplash
              </figcaption>
            </figure>
          </section>

          {/* One plain block below the fold — single column, no grids */}
          <section className="border-t border-border py-12">
            <div className="max-w-xl space-y-6">
              <h2 className="text-lg font-semibold text-foreground">How it works</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                US stocks and crypto trade on the Alpaca sandbox, and LuSE
                shares trade on the PalmCacia paper market.
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Prices are live from the market, or shown as unavailable when
                a feed does not answer — never invented.
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Create an account, complete onboarding, link your Alpaca
                account, and place your first trade from the same buy screen
                for stocks and crypto.
              </p>
            </div>
          </section>
        </div>

        <footer className="border-t border-border">
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
            <p className="text-xs text-muted-foreground">
              © {new Date().getFullYear()} PalmCacia. All rights reserved.
            </p>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Helmet><title>PalmCacia — Trade US Stocks, Crypto & Zambian Markets</title><meta name="description" content="PalmCacia is a stock and crypto trading platform for Zambian and global retail traders: US stocks, crypto, and Zambian (LuSE) and African market access." /><link rel="canonical" href={`${window.location.origin}/`} /></Helmet>
      <TickerStrip />
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5">
          <h1 className="text-xl font-semibold text-foreground">Home</h1>
          {/* Quiet secondary links only — the one primary action lives in
              the account dashboard below. */}
          <div className="flex gap-4 text-sm">
            <Link to="/watchlist" className="text-muted-foreground underline-offset-4 hover:underline">
              Watchlist
            </Link>
            <Link to="/portfolio" className="text-muted-foreground underline-offset-4 hover:underline">
              Portfolio
            </Link>
          </div>
        </div>

        <section>
          <PortfolioPerformance />
        </section>
        {/* F-12: home ends at the watchlist (inside PortfolioPerformance).
            The Markets table, Movers panel and news that used to follow here
            are gone — they belong on /markets, not below the watchlist. */}
      </div>
    </div>
  );
}
