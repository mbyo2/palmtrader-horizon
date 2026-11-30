import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Link, useNavigate } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { Skeleton } from "@/components/ui/skeleton";
import TickerStrip from "@/components/home/TickerStrip";
import PortfolioPerformance from "@/components/Dashboard/PortfolioPerformance";

/**
 * Homepage — Robinhood-simple (CEO direction 2026-11-30, overrides any
 * Coinbase-style cues): one headline, ONE primary CTA, clean simple hero,
 * lots of breathing room. No ticker tape, no multi-column stats grids, no
 * dense market tables, no movers panels, no exchange-style banners, no
 * futures / order-book language on the landing page. The markets live
 * behind sign-up, on /markets. Signed-in app keeps its dark theme.
 *
 * Imagery (F-09): one real Unsplash photograph of a real person — a
 * professional Black woman — verified with curl HEAD (200 image/jpeg).
 * Never AI-generated faces, never stock charts as imagery.
 */

const HERO_PHOTO =
  "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=1200&q=80&auto=format&fit=crop";

export default function Index() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const isLoggedIn = !!user;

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

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-background">
        <Helmet>
          <title>PalmCacia — Trade US Stocks, Crypto & Zambian Markets</title>
          <meta
            name="description"
            content="PalmCacia is a trading app for US stocks, crypto and Lusaka Securities Exchange shares — priced in US dollars and Zambian kwacha."
          />
        </Helmet>
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          {/* Hero — one headline, one sub-line, one primary CTA, one photo */}
          <section className="py-16 sm:py-24">
            <div className="max-w-xl">
              <h1 className="text-4xl font-semibold leading-tight text-foreground sm:text-5xl">
                Trade crypto, US stocks and LuSE shares in one place
              </h1>
              <p className="max-w-xl pt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
                Bitcoin and global crypto pairs, US-listed stocks and shares on
                the Lusaka Securities Exchange — priced in US dollars and
                Zambian kwacha, with live prices.
              </p>
              <div className="pt-8">
                <Button onClick={() => navigate("/auth?mode=signup")} className="font-semibold" size="lg">
                  Create account
                </Button>
              </div>
              <p className="pt-4 text-sm text-muted-foreground">
                Already have an account?{" "}
                <Link to="/auth" className="text-foreground underline underline-offset-4">
                  Sign in
                </Link>
              </p>
            </div>
            <figure className="pt-12">
              <img
                src={HERO_PHOTO}
                alt="A professional woman smiling"
                className="w-full max-w-2xl rounded-2xl object-cover"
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
          <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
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
