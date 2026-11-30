import { Helmet } from "react-helmet-async";

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useQuery } from "@tanstack/react-query";
import ProChart from "@/components/Trading/ProChart";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { AlpacaPaperService } from "@/services/AlpacaPaperService";
import { TooltipProvider } from "@/components/ui/tooltip";
import CryptoTrading from "@/components/Trading/CryptoTrading";
import { useCryptoData } from "@/hooks/useCryptoData";
import { CryptoErrorBoundary } from "@/components/ErrorBoundary/CryptoErrorBoundary";
import { isDemo, isDemoSync } from '@/services/demo/DemoBackend';
import { generateChartData, getCryptoPrice } from '@/services/demo/demoMarket';
import { loadDemoState } from '@/services/demo/demoStore';

const popularCryptos = [
  { symbol: "bitcoin", name: "Bitcoin", ticker: "BTC" },
  { symbol: "ethereum", name: "Ethereum", ticker: "ETH" },
  { symbol: "solana", name: "Solana", ticker: "SOL" },
  { symbol: "ripple", name: "XRP", ticker: "XRP" },
  { symbol: "cardano", name: "Cardano", ticker: "ADA" },
  { symbol: "polkadot", name: "Polkadot", ticker: "DOT" },
];

const Crypto = () => {
  const [selectedCrypto, setSelectedCrypto] = useState(popularCryptos[0]);
  
  const { data: cryptoData, isLoading } = useQuery({
    queryKey: ['cryptoHistorical', selectedCrypto.symbol],
    queryFn: async () => {
      if (isDemoSync()) {
        return generateChartData(selectedCrypto.ticker, 30).map((c, i) => ({
          symbol: selectedCrypto.ticker,
          timestamp: (Date.now() - (29 - i) * 86400000).toString(),
          price: c.close, close: c.close, type: 'crypto' as const,
        }));
      }
      try {
        const response = await fetch(
          `https://api.coingecko.com/api/v3/coins/${selectedCrypto.symbol}/market_chart?vs_currency=usd&days=30&interval=daily`
        );
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (data.prices) {
          return data.prices.map(([timestamp, price]: [number, number]) => ({
            symbol: selectedCrypto.ticker, timestamp: timestamp.toString(),
            price, close: price, type: 'crypto' as const
          }));
        }
        return [];
      } catch {
        // Return empty array on API failure - show error state instead of mock data
        return [];
      }
    },
    staleTime: 5 * 60 * 1000, retry: 1,
  });
  
  return (
    <CryptoErrorBoundary>
      <Helmet><title>Crypto Trading — PalmCacia</title><meta name="description" content="Trade major cryptocurrencies on PalmCacia's exchange-style interface, with an order book, charts and portfolio tracking." /><link rel="canonical" href={`${window.location.origin}/crypto`} /></Helmet>
      <div className="container py-4 sm:py-6 px-3 sm:px-4 space-y-6">
        <h1 className="text-2xl sm:text-3xl font-bold">Cryptocurrency</h1>
        
        {/* Crypto selector grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {popularCryptos.map((crypto) => (
            <Card 
              key={crypto.symbol}
              className={`cursor-pointer transition-all hover:shadow-md ${
                selectedCrypto.symbol === crypto.symbol ? 'ring-2 ring-primary' : ''
              }`}
              onClick={() => setSelectedCrypto(crypto)}
            >
              <CardHeader className="p-3">
                <CardTitle className="text-sm flex justify-between items-center">
                  <span className="truncate">{crypto.name}</span>
                  <span className="text-muted-foreground text-xs">{crypto.ticker}</span>
                </CardTitle>
                <CryptoErrorBoundary fallback={<div className="text-xs text-muted-foreground">--</div>}>
                  <PriceTicker cryptoId={crypto.symbol} />
                </CryptoErrorBoundary>
              </CardHeader>
            </Card>
          ))}
        </div>
        
        {/* Chart + Trading */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
          <div className="lg:col-span-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">{selectedCrypto.name} Chart</CardTitle>
                <CardDescription className="text-sm">Professional chart — timeframes, indicators and drawing tools</CardDescription>
              </CardHeader>
              <CardContent className="p-2 sm:p-4">
                <ProChart instrument={selectedCrypto.ticker} height={430} />
              </CardContent>
            </Card>
          </div>
          
          <div>
            <Tabs defaultValue="trade" className="space-y-4">
              <TabsList className="grid grid-cols-2 w-full">
                <TabsTrigger value="trade">Trade</TabsTrigger>
                <TabsTrigger value="portfolio">Portfolio</TabsTrigger>
              </TabsList>
              
              <TabsContent value="trade">
                <CryptoErrorBoundary>
                  <CryptoTrading />
                </CryptoErrorBoundary>
              </TabsContent>
              
              <TabsContent value="portfolio">
                <CryptoErrorBoundary>
                  <CryptoPortfolio />
                </CryptoErrorBoundary>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>
    </CryptoErrorBoundary>
  );
};

const PriceTicker = ({ cryptoId }: { cryptoId: string }) => {
  const { price, change, isLoading } = useCryptoData(cryptoId);
  
  const formatPrice = (p: number | null) => {
    if (!p) return "Unavailable";
    if (p >= 1000) return `$${p.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
    if (p >= 1) return `$${p.toFixed(2)}`;
    return `$${p.toFixed(4)}`;
  };

  return (
    <div className="flex justify-between items-center mt-1">
      <div className="text-sm font-semibold">
        {isLoading ? "..." : formatPrice(price)}
      </div>
      <div className={`text-xs ${change && change >= 0 ? 'text-gain' : 'text-loss'}`}>
        {isLoading ? "..." : `${change && change >= 0 ? '+' : ''}${change?.toFixed(2) || '0.00'}%`}
      </div>
    </div>
  );
};

const CryptoPortfolio = () => {
  const { data: portfolio, isLoading } = useQuery({
    queryKey: ['cryptoPortfolio'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (await isDemo()) {
        const tickers = popularCryptos.map(c => c.ticker);
        return loadDemoState().cryptoWallets
          .filter(w => w.wallet_type === 'spot' && tickers.includes(w.currency) && (w.available_balance + w.locked_balance) > 0)
          .map(w => ({
            id: w.id, symbol: w.currency,
            shares: w.available_balance + w.locked_balance,
            average_price: getCryptoPrice(w.currency),
          }));
      }

      if (!user) return [];
      // Signed-in holdings live on the Alpaca sandbox — read positions back
      // from Alpaca (the same source the trade panel and Portfolio use),
      // not the local portfolio table, which Alpaca trades never write to.
      const res = await AlpacaPaperService.getPositions();
      const tickers = popularCryptos.map(c => c.ticker);
      return (res.positions ?? [])
        .filter((p: any) => {
          const sym = String(p.symbol ?? '');
          return sym.endsWith('USD') && tickers.includes(sym.slice(0, -3));
        })
        .map((p: any) => ({
          id: `alpaca-${p.symbol}`,
          symbol: String(p.symbol).slice(0, -3),
          shares: Number(p.qty ?? 0),
          average_price: Number(p.avg_entry_price ?? 0),
        }));
    },
    retry: 3,
  });
  
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Crypto Portfolio</CardTitle>
        <CardDescription className="text-sm">Your holdings</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          Array(3).fill(0).map((_, i) => (
            <div key={i} className="flex justify-between py-2 border-b last:border-0">
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-5 w-24" />
            </div>
          ))
        ) : portfolio && portfolio.length > 0 ? (
          portfolio.map((item) => {
            const crypto = popularCryptos.find(c => c.ticker === item.symbol);
            return (
              <div key={item.id} className="flex justify-between py-2 border-b last:border-0">
                <div>
                  <div className="font-medium text-sm">{crypto?.name || item.symbol}</div>
                  <div className="text-xs text-muted-foreground">{item.symbol}</div>
                </div>
                <div className="text-right">
                  <div className="font-medium text-sm">{item.shares.toFixed(8)} {item.symbol}</div>
                  <div className="text-xs text-muted-foreground">${(item.shares * item.average_price).toFixed(2)}</div>
                </div>
              </div>
            );
          })
        ) : (
          <div className="py-6 text-center text-muted-foreground text-sm">
            No cryptocurrency holdings yet
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default Crypto;
