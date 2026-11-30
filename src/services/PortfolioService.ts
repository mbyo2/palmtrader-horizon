
import { supabase } from "@/integrations/supabase/client";
import { fetchQuotes } from "./PriceService";
import type { QuoteRequest } from "./PriceService";
import { isDemo } from '@/services/demo/DemoBackend';
import { DemoStockTrading } from '@/services/demo/demoStocks';
import { AlpacaPaperService } from "./AlpacaPaperService";
import { isAlpacaCryptoSymbol, ALPACA_CRYPTO_BASES } from "./venueRouting";
import { getStockDef } from "./demo/demoMarket";

/** Normalise a position symbol for de-dup: Alpaca 'BTCUSD' vs legacy 'BTC'. */
function normaliseSymbol(symbol: string): string {
  const s = symbol.toUpperCase();
  if (isAlpacaCryptoSymbol(s)) return s.slice(0, -3);
  return s;
}

/** Asset class for a legacy `portfolio` row, for PriceService valuation. */
function assetClassFor(symbol: string): QuoteRequest["assetClass"] {
  const s = symbol.toUpperCase();
  if (isAlpacaCryptoSymbol(s) || ALPACA_CRYPTO_BASES.has(s)) return "crypto";
  if (getStockDef(s)?.market === "LuSE") return "luse";
  return "stock";
}

export interface PortfolioPosition {
  id: string;
  symbol: string;
  shares: number;
  averagePrice: number;
  currentPrice?: number;
  currentValue?: number;
  totalGainLoss?: number;
  gainLossPercentage?: number;
  /** True when PriceService could not value this position right now. */
  priceUnavailable?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PortfolioSummary {
  totalValue: number;
  totalGainLoss: number;
  gainLossPercentage: number;
  totalInvested: number;
  positionsCount: number;
}

export class PortfolioService {
  static async getPortfolio(userId: string): Promise<PortfolioPosition[]> {
    if (await isDemo()) return DemoStockTrading.getPortfolio() as unknown as PortfolioPosition[];
    const { data, error } = await supabase
      .from("portfolio")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });

    if (error) throw error;

    // Value every position through the shared PriceService contract.
    // A quote that comes back unavailable stays unvalued (undefined
    // currentValue / gain) so the UI can say so honestly instead of
    // silently pricing the position at its purchase price.
    const rows = data || [];
    const quotes = await fetchQuotes(
      rows.map((p) => ({ symbol: p.symbol, assetClass: assetClassFor(p.symbol) }))
    );
    const quoteBySymbol = new Map(quotes.map((q) => [q.symbol.toUpperCase(), q]));

    const legacy = rows.map((position) => {
      const quote = quoteBySymbol.get(position.symbol.toUpperCase());
      const base = {
        id: position.id,
        symbol: position.symbol,
        shares: position.shares,
        averagePrice: position.average_price,
        createdAt: position.created_at,
        updatedAt: position.updated_at,
      };
      if (!quote || quote.unavailable || quote.price === null) {
        return { ...base, priceUnavailable: true };
      }
      const currentPrice = quote.price;
      const currentValue = position.shares * currentPrice;
      const totalCost = position.shares * position.average_price;
      const totalGainLoss = currentValue - totalCost;
      const gainLossPercentage = totalCost > 0 ? (totalGainLoss / totalCost) * 100 : 0;
      return {
        ...base,
        currentPrice,
        currentValue,
        totalGainLoss,
        gainLossPercentage,
        priceUnavailable: false,
      };
    });

    // F-04: Home Positions read ONLY the legacy `portfolio` table, so a
    // filled Alpaca holding (BTC, AAPL) was invisible on Home while the
    // Portfolio page showed it (it reads Alpaca live). Merge the live
    // Alpaca positions here — same source the Portfolio page uses — with
    // Alpaca winning on symbol collisions. A venue failure degrades to the
    // legacy rows only, never to a fabricated position.
    try {
      const { positions: alpacaPositions } = await AlpacaPaperService.getPositions();
      const live = (alpacaPositions ?? []).map((p: any) => {
        const shares = Number(p.qty ?? 0);
        const averagePrice = Number(p.avg_entry_price ?? 0);
        const currentPrice = Number(p.current_price ?? p.lastday_price ?? 0);
        const currentValue = Number(p.market_value ?? shares * currentPrice);
        const totalCost = Number(p.cost_basis ?? shares * averagePrice);
        const totalGainLoss = Number(p.unrealized_pl ?? currentValue - totalCost);
        const gainLossPercentage = totalCost > 0 ? (totalGainLoss / totalCost) * 100 : 0;
        return {
          id: `alpaca:${String(p.symbol ?? "").toUpperCase()}`,
          symbol: String(p.symbol ?? "").toUpperCase(),
          shares,
          averagePrice,
          currentPrice: currentPrice > 0 ? currentPrice : undefined,
          currentValue,
          totalGainLoss,
          gainLossPercentage,
          priceUnavailable: !(currentPrice > 0),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        } as PortfolioPosition;
      });
      const liveSymbols = new Set(live.map((p) => normaliseSymbol(p.symbol)));
      return [
        ...live,
        ...legacy.filter((p) => !liveSymbols.has(normaliseSymbol(p.symbol))),
      ];
    } catch {
      return legacy;
    }
  }

  static async getPortfolioSummary(userId: string): Promise<PortfolioSummary> {
    if (await isDemo()) return DemoStockTrading.getPortfolioSummary() as unknown as PortfolioSummary;
    const positions = await this.getPortfolio(userId);

    // Only positions PriceService could actually value count toward the
    // totals — an unavailable quote must not silently value at cost.
    const valued = positions.filter((pos) => !pos.priceUnavailable && pos.currentValue !== undefined);
    const totalValue = valued.reduce((sum, pos) => sum + (pos.currentValue || 0), 0);
    const totalInvested = valued.reduce((sum, pos) => sum + (pos.shares * pos.averagePrice), 0);
    const totalGainLoss = totalValue - totalInvested;
    const gainLossPercentage = totalInvested > 0 ? (totalGainLoss / totalInvested) * 100 : 0;

    return {
      totalValue,
      totalGainLoss,
      gainLossPercentage,
      totalInvested,
      positionsCount: positions.length
    };
  }

  static async getPosition(userId: string, symbol: string): Promise<PortfolioPosition | null> {
    if (await isDemo()) return (DemoStockTrading.getPortfolio().find(p => p.symbol === symbol) || null) as unknown as PortfolioPosition | null;
    const { data, error } = await supabase
      .from("portfolio")
      .select("*")
      .eq("user_id", userId)
      .eq("symbol", symbol)
      .maybeSingle();

    if (error || !data) return null;

    const [quote] = await fetchQuotes([symbol]);
    const base = {
      id: data.id,
      symbol: data.symbol,
      shares: data.shares,
      averagePrice: data.average_price,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
    if (!quote || quote.unavailable || quote.price === null) {
      return { ...base, priceUnavailable: true };
    }
    const currentPrice = quote.price;
    const currentValue = data.shares * currentPrice;
    const totalCost = data.shares * data.average_price;
    const totalGainLoss = currentValue - totalCost;
    const gainLossPercentage = totalCost > 0 ? (totalGainLoss / totalCost) * 100 : 0;
    return {
      ...base,
      currentPrice,
      currentValue,
      totalGainLoss,
      gainLossPercentage,
      priceUnavailable: false,
    };
  }

  static async refreshPortfolio(userId: string): Promise<void> {
    if (await isDemo()) return;
    // This could trigger a background refresh of all portfolio positions
    // For now, we'll just update the updated_at timestamp
    await supabase
      .from("portfolio")
      .update({ updated_at: new Date().toISOString() })
      .eq("user_id", userId);
  }
}
