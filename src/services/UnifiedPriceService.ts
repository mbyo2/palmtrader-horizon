import { finnhubSocket } from '@/utils/finnhubSocket';
import { fetchQuote, type AssetClass } from '@/services/PriceService';

interface PriceData {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  timestamp: number;
  source?: 'alpaca' | 'finnhub' | 'demo' | 'cached';
  isDemo?: boolean;
}

type PriceCallback = (data: PriceData) => void;

const CRYPTO_BASES = new Set([
  'BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'USDT', 'USDC', 'LTC', 'DOT', 'LINK',
]);

function assetClassFor(symbol: string): AssetClass {
  const s = symbol.toUpperCase();
  if (s.includes('-') || s.includes('/')) return 'crypto';
  if (CRYPTO_BASES.has(s)) return 'crypto';
  return 'stock';
}

/**
 * UnifiedPriceService — subscription facade over the single PriceService
 * pipeline plus the Finnhub realtime socket.
 *
 * HONESTY RULE: this service never invents a price. There are no hardcoded
 * base prices and no random-walk simulation. If no real source has data for
 * a symbol, subscribers simply receive nothing until a real quote arrives
 * (and the UI shows its unavailable state).
 */
class UnifiedPriceService {
  private static instance: UnifiedPriceService;
  private subscribers = new Map<string, Set<PriceCallback>>();
  private priceCache = new Map<string, PriceData>();
  private unsubscribeFromSocket: (() => void) | null = null;
  private initialized = false;
  private retryTimers = new Map<string, ReturnType<typeof setTimeout>>();

  private constructor() {}

  static getInstance(): UnifiedPriceService {
    if (!UnifiedPriceService.instance) {
      UnifiedPriceService.instance = new UnifiedPriceService();
    }
    return UnifiedPriceService.instance;
  }

  initialize(): void {
    if (this.initialized) return;

    this.unsubscribeFromSocket = finnhubSocket.onMarketData((data) => {
      if (data.price <= 0) return; // Ignore zero prices

      const priceData: PriceData = {
        symbol: data.symbol,
        price: data.price,
        change: data.change || 0,
        changePercent: data.changePercent || 0,
        timestamp: data.timestamp,
        source: 'finnhub',
        isDemo: false,
      };

      this.priceCache.set(data.symbol, priceData);
      this.notifySubscribers(data.symbol, priceData);
    });

    this.initialized = true;
  }

  subscribe(symbol: string, callback: PriceCallback): () => void {
    if (!this.initialized) {
      this.initialize();
    }

    if (!this.subscribers.has(symbol)) {
      this.subscribers.set(symbol, new Set());
      finnhubSocket.subscribe(symbol);
    }

    this.subscribers.get(symbol)!.add(callback);

    // Send cached price immediately if available
    const cached = this.priceCache.get(symbol);
    if (cached && cached.price > 0) {
      setTimeout(() => callback(cached), 0);
    } else {
      this.fetchAndPublish(symbol);
    }

    return () => {
      const symbolSubscribers = this.subscribers.get(symbol);
      if (symbolSubscribers) {
        symbolSubscribers.delete(callback);
        if (symbolSubscribers.size === 0) {
          this.subscribers.delete(symbol);
          finnhubSocket.unsubscribe(symbol);
          const timer = this.retryTimers.get(symbol);
          if (timer) {
            clearTimeout(timer);
            this.retryTimers.delete(symbol);
          }
        }
      }
    };
  }

  private async fetchAndPublish(symbol: string): Promise<void> {
    const quote = await fetchQuote(symbol, assetClassFor(symbol)).catch(() => null);
    if (quote && !quote.unavailable && quote.price !== null && quote.price > 0) {
      const priceData: PriceData = {
        symbol,
        price: quote.price,
        change: 0,
        changePercent: quote.change24h ?? 0,
        timestamp: quote.asOf ?? Date.now(),
        source: quote.source === 'cache' ? 'cached' : quote.source === 'alpaca' ? 'alpaca' : 'finnhub',
        isDemo: false,
      };
      // Compute the absolute change when we have a real percent.
      if (quote.change24h !== null) {
        priceData.change = parseFloat(((quote.price * quote.change24h) / 100).toFixed(4));
      }
      this.priceCache.set(symbol, priceData);
      this.notifySubscribers(symbol, priceData);
      return;
    }
    // No real data yet — retry quietly while someone is listening.
    if (this.subscribers.has(symbol) && !this.retryTimers.has(symbol)) {
      const timer = setTimeout(() => {
        this.retryTimers.delete(symbol);
        if (this.subscribers.has(symbol)) this.fetchAndPublish(symbol);
      }, 30_000);
      this.retryTimers.set(symbol, timer);
    }
  }

  private notifySubscribers(symbol: string, data: PriceData): void {
    const callbacks = this.subscribers.get(symbol);
    if (callbacks) {
      callbacks.forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error('Error in price callback:', error);
        }
      });
    }
  }

  getCachedPrice(symbol: string): PriceData | undefined {
    return this.priceCache.get(symbol);
  }

  getConnectionStatus(): 'connected' | 'connecting' | 'disconnected' {
    return finnhubSocket.getConnectionStatus();
  }

  /** True when at least one real price is on hand — data IS available. */
  hasCachedData(): boolean {
    return this.priceCache.size > 0;
  }

  /** User-initiated retry of the realtime price connection. */
  reconnect(): void {
    finnhubSocket.reconnect();
  }

  destroy(): void {
    if (this.unsubscribeFromSocket) {
      this.unsubscribeFromSocket();
    }
    this.retryTimers.forEach(timer => clearTimeout(timer));
    this.retryTimers.clear();
    this.subscribers.clear();
    this.priceCache.clear();
    this.initialized = false;
  }
}

export const unifiedPriceService = UnifiedPriceService.getInstance();
