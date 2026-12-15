import { supabase } from "@/integrations/supabase/client";
import { isDemo, isDemoSync } from '@/services/demo/DemoBackend';
import { DemoConvert } from '@/services/demo/demoExchange';
import { crossRate } from '@/services/demo/demoMarket';
import { fetchQuote } from '@/services/PriceService';

export interface ConvertQuote {
  fromCurrency: string;
  toCurrency: string;
  fromAmount: number;
  toAmount: number;
  rate: number;
  fee: number;
  expiresAt: Date;
}

export interface ConvertHistory {
  id: string;
  user_id: string;
  from_currency: string;
  to_currency: string;
  from_amount: number;
  to_amount: number;
  rate: number;
  fee: number;
  status: 'pending' | 'completed' | 'failed';
  created_at: string;
}

export class ConvertService {
  private static readonly FEE_PERCENTAGE = 0.001; // 0.1% fee
  private static readonly QUOTE_VALIDITY_SECONDS = 10;

  // Supported currencies only — rates always come from the real price
  // pipeline (PriceService/CoinGecko), never hardcoded numbers.
  private static readonly SUPPORTED = ['BTC','ETH','SOL','XRP','ADA','DOT','DOGE','USDT','USDC','USD'];

  private static async usdPrice(currency: string): Promise<number> {
    if (currency === 'USD') return 1;
    const q = await fetchQuote(currency, 'crypto');
    if (q.unavailable || !q.price || q.price <= 0) {
      throw new Error(`No live price available for ${currency} right now`);
    }
    return q.price;
  }

  static async getQuote(fromCurrency: string, toCurrency: string, fromAmount: number): Promise<ConvertQuote> {
    if (await isDemo()) return DemoConvert.getQuote(fromCurrency, toCurrency, fromAmount);
    const [fromRate, toRate] = await Promise.all([this.usdPrice(fromCurrency), this.usdPrice(toCurrency)]);
    
    const rate = fromRate / toRate;
    const fee = fromAmount * this.FEE_PERCENTAGE;
    const netAmount = fromAmount - fee;
    const toAmount = netAmount * rate;

    const expiresAt = new Date();
    expiresAt.setSeconds(expiresAt.getSeconds() + this.QUOTE_VALIDITY_SECONDS);

    return {
      fromCurrency,
      toCurrency,
      fromAmount,
      toAmount,
      rate,
      fee,
      expiresAt
    };
  }

  static async executeConvert(
    userId: string,
    fromCurrency: string,
    toCurrency: string,
    fromAmount: number
  ): Promise<{ success: boolean; toAmount?: number; error?: string }> {
    void userId; void fromCurrency; void toCurrency; void fromAmount;
    if (await isDemo()) return DemoConvert.executeConvert(userId, fromCurrency, toCurrency, fromAmount);
    // No venue settles a convert for signed-in users yet (Alpaca Sandbox
    // spot pairs are the real route). Refuse honestly instead of writing
    // a fake 'completed' history row with no balance movement.
    return { success: false, error: 'Convert is not available on your account yet — use Spot trading (Alpaca Sandbox pairs) to trade crypto.' };
  }

  static async getHistory(userId: string, limit: number = 50): Promise<ConvertHistory[]> {
    if (await isDemo()) return DemoConvert.getHistory(userId, limit);
    const { data, error } = await supabase
      .from('convert_history')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;

    return (data || []).map(h => ({
      ...h,
      status: h.status as 'pending' | 'completed' | 'failed',
      from_amount: Number(h.from_amount),
      to_amount: Number(h.to_amount),
      rate: Number(h.rate),
      fee: Number(h.fee)
    }));
  }

  static getSupportedCurrencies(): string[] {
    const base = [...this.SUPPORTED];
    // Demo mode adds ZMW (and the live cross-rate engine behind it).
    return isDemoSync() ? [...base, 'ZMW'] : base;
  }

  static getRate(fromCurrency: string, toCurrency: string): number {
    // Synchronous rate exists only in demo mode; signed-in quotes are
    // async via getQuote() (real prices). 0 = no rate, never invented.
    if (isDemoSync()) return crossRate(fromCurrency, toCurrency);
    return 0;
  }
}
