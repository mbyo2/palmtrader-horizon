import { useState } from 'react';
import { Button } from "@/components/ui/button";
import TradeFlowPanel from "@/components/Trading/TradeFlowPanel";

/**
 * Crypto trading on the Crypto page.
 *
 * All buy/sell interaction lives in TradeFlowPanel — the shared skeleton
 * (amount-first entry → itemised review → confirm → clear result) that
 * executes exchange crypto through the Alpaca Sandbox API for real.
 * This component only owns the asset selector.
 *
 * (Previously this form fired orders directly with toast-only feedback;
 * with the sonner Toaster unmounted those toasts rendered nowhere, so a
 * Bitcoin buy appeared to silently do nothing. TradeFlowPanel keeps every
 * state — review, success, failure — inline in the UI instead.)
 */
const POPULAR_CRYPTOS = [
  { symbol: 'bitcoin', name: 'Bitcoin', ticker: 'BTC' },
  { symbol: 'ethereum', name: 'Ethereum', ticker: 'ETH' },
  { symbol: 'solana', name: 'Solana', ticker: 'SOL' },
  { symbol: 'ripple', name: 'XRP', ticker: 'XRP' },
  { symbol: 'cardano', name: 'Cardano', ticker: 'ADA' },
  { symbol: 'polkadot', name: 'Polkadot', ticker: 'DOT' },
];

export default function CryptoTrading() {
  const [selectedCrypto, setSelectedCrypto] = useState(POPULAR_CRYPTOS[0]);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {POPULAR_CRYPTOS.map((crypto) => (
          <Button
            key={crypto.symbol}
            variant={selectedCrypto.symbol === crypto.symbol ? "default" : "outline"}
            onClick={() => setSelectedCrypto(crypto)}
            className="w-full text-xs"
          >
            {crypto.ticker}
          </Button>
        ))}
      </div>

      <TradeFlowPanel
        key={selectedCrypto.ticker}
        symbol={selectedCrypto.ticker}
        assetName={selectedCrypto.name}
        assetClass="crypto"
      />
    </div>
  );
}
