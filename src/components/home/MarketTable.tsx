import { useMemo, useState } from "react";
import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import { CRYPTO_PAIRS, STOCKS } from "@/services/demo/demoMarket";
import { useQuotes } from "@/hooks/useQuote";
import type { AssetClass, Quote } from "@/services/PriceService";
import { fmtChange, fmtPrice } from "./format";

type TabId = "crypto" | "us" | "luse";

interface Row {
  id: string;
  symbol: string;
  name: string;
  currency: "USD" | "ZMW";
  assetClass: AssetClass;
}

const CRYPTO_NAMES: Record<string, string> = {
  BTC: "Bitcoin", ETH: "Ethereum", BNB: "BNB", SOL: "Solana", XRP: "XRP",
  ADA: "Cardano", DOGE: "Dogecoin", USDT: "Tether",
};

function rowsFor(tab: TabId): Row[] {
  if (tab === "crypto") {
    return CRYPTO_PAIRS.filter((p) => p.quote === "USDT").map((p) => ({
      id: p.id,
      symbol: p.id.replace("-", "/"),
      name: CRYPTO_NAMES[p.base] || p.base,
      currency: "USD" as const,
      assetClass: "crypto" as const,
    }));
  }
  const market = tab === "us" ? "US" : "LuSE";
  return STOCKS.filter((s) => s.market === market).map((s) => ({
    id: s.symbol,
    symbol: s.symbol,
    name: s.name,
    currency: s.currency,
    assetClass: (tab === "luse" ? "luse" : "stock") as AssetClass,
  }));
}

function allRows(): Row[] {
  return [...rowsFor("crypto"), ...rowsFor("us"), ...rowsFor("luse")];
}

const TABS: { id: TabId; label: string }[] = [
  { id: "crypto", label: "Crypto" },
  { id: "us", label: "US Stocks" },
  { id: "luse", label: "LuSE" },
];

function PriceCell({ quote, currency, loading }: { quote?: Quote; currency: string; loading: boolean }) {
  if (loading && !quote) return <span className="tabular-nums text-muted-foreground">—</span>;
  if (!quote || quote.unavailable || quote.price === null)
    return <span className="text-xs text-muted-foreground">Price unavailable</span>;
  return <span className="tabular-nums text-foreground">{fmtPrice(quote.price, currency)}</span>;
}

function ChangeCell({ quote }: { quote?: Quote }) {
  if (!quote || quote.unavailable || quote.change24h === null)
    return <span className="tabular-nums text-muted-foreground">—</span>;
  const up = quote.change24h >= 0;
  return (
    <span className={`tabular-nums ${up ? "text-gain" : "text-loss"}`}>
      {fmtChange(quote.change24h)}
    </span>
  );
}

/**
 * The homepage market table — the Binance/Coinbase pattern: text tabs, a
 * hairline-divided table, tabular prices, change as coloured text. Prices
 * come only from the PriceService pipeline; unsourced rows say so.
 */
export const MarketTable = () => {
  const [tab, setTab] = useState<TabId>("crypto");
  const rows = rowsFor(tab);
  const requests = useMemo(
    () => rows.map((r) => ({ symbol: r.id, assetClass: r.assetClass })),
    [tab] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const { data: quotes, isLoading } = useQuotes(requests);
  const byId = useMemo(() => {
    const map = new Map<string, Quote>();
    (quotes || []).forEach((q, idx) => map.set(rows[idx].id, q));
    return map;
  }, [quotes, rows]);

  return (
    <div>
      <div className="flex items-center justify-between border-b border-border">
        <div className="flex gap-5">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`-mb-px border-b-2 pb-2 text-sm font-medium ${
                tab === t.id
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <Link
          to="/markets"
          className="flex items-center gap-1 pb-2 text-xs text-muted-foreground hover:text-foreground"
        >
          All markets <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 px-1 pb-1 pt-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:grid-cols-[1fr_110px_90px] sm:gap-x-4">
        <span>Name</span>
        <span className="text-right">Last price</span>
        <span className="hidden text-right sm:block">24h %</span>
      </div>
      <div className="divide-y divide-border">
        {rows.map((row) => {
          const quote = byId.get(row.id);
          return (
            <Link
              key={row.id}
              to={`/trade/${row.id}`}
              className="grid grid-cols-[1fr_auto] items-center gap-x-3 px-1 py-2.5 hover:bg-accent/60 sm:grid-cols-[1fr_110px_90px] sm:gap-x-4"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-foreground">{row.symbol}</span>
                <span className="block truncate text-xs text-muted-foreground">{row.name}</span>
              </span>
              <span className="text-right text-sm">
                <PriceCell quote={quote} currency={row.currency} loading={isLoading} />
                <span className="block text-xs sm:hidden">
                  <ChangeCell quote={quote} />
                </span>
              </span>
              <span className="hidden text-right text-sm sm:block">
                <ChangeCell quote={quote} />
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
};

interface MoverRow extends Row {
  quote?: Quote;
}

/** Top gainers / top losers across every listed instrument, as plain lists.
 *  Only instruments with a real sourced 24h change are ranked. */
export const MoversPanel = () => {
  const rows = useMemo(() => allRows(), []);
  const requests = useMemo(
    () => rows.map((r) => ({ symbol: r.id, assetClass: r.assetClass })),
    [rows]
  );
  const { data: quotes, isLoading } = useQuotes(requests);

  const withChange: MoverRow[] = rows
    .map((r, idx) => ({ ...r, quote: quotes?.[idx] }))
    .filter((r) => r.quote && !r.quote.unavailable && r.quote.change24h !== null);
  const sorted = [...withChange].sort(
    (a, b) => (b.quote!.change24h as number) - (a.quote!.change24h as number)
  );
  const gainers = sorted.filter((r) => (r.quote!.change24h as number) > 0).slice(0, 5);
  const losers = sorted
    .filter((r) => (r.quote!.change24h as number) < 0)
    .slice(-5)
    .reverse();

  const List = ({ title, rows: listRows }: { title: string; rows: MoverRow[] }) => (
    <div>
      <h3 className="pb-2 text-sm font-semibold text-foreground">{title}</h3>
      <div className="divide-y divide-border border-t border-border">
        {listRows.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">
            {isLoading ? "Loading market data…" : "No market movers available right now."}
          </p>
        ) : (
          listRows.map((r) => (
            <Link
              key={r.id}
              to={`/trade/${r.id}`}
              className="flex items-baseline justify-between gap-3 py-2 hover:bg-accent/60"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{r.symbol}</span>
                <span className="block truncate text-xs text-muted-foreground">{r.name}</span>
              </span>
              <span className="text-right">
                <span className="block text-sm">
                  <PriceCell quote={r.quote} currency={r.currency} loading={false} />
                </span>
                <span className="block text-xs">
                  <ChangeCell quote={r.quote} />
                </span>
              </span>
            </Link>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="grid gap-8 sm:grid-cols-2">
      <List title="Top gainers" rows={gainers} />
      <List title="Top losers" rows={losers} />
    </div>
  );
};
