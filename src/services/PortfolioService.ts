
import { supabase } from "@/integrations/supabase/client";
import { fetchQuotes } from "./PriceService";
import { isDemo } from '@/services/demo/DemoBackend';
import { DemoStockTrading } from '@/services/demo/demoStocks';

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
    const quotes = await fetchQuotes(rows.map((p) => p.symbol));
    const quoteBySymbol = new Map(quotes.map((q) => [q.symbol.toUpperCase(), q]));

    return rows.map((position) => {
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
