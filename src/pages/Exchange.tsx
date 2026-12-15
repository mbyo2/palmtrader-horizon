import { Helmet } from "react-helmet-async";
import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { WalletOverview } from '@/components/Exchange/WalletOverview';
import { P2PTrading } from '@/components/Exchange/P2PTrading';
import { SpotTrading } from '@/components/Exchange/SpotTrading';
import { ConvertSwap } from '@/components/Exchange/ConvertSwap';
import { EarnStaking } from '@/components/Exchange/EarnStaking';
import { FuturesTrading } from '@/components/Exchange/FuturesTrading';
import { Launchpad } from '@/components/Exchange/Launchpad';
import CopyTradingSystem from '@/components/Social/CopyTradingSystem';
import CryptoOnchainPanel from '@/components/Exchange/CryptoOnchainPanel';
import { 
  Wallet, 
  Users, 
  TrendingUp, 
  ArrowDownUp, 
  Percent, 
  Rocket,
  BarChart3,
  Copy,
  Bitcoin
} from 'lucide-react';

const Exchange = () => {
  const [activeTab, setActiveTab] = useState('wallet');

  const tabs = [
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'onchain', label: 'On-chain', icon: Bitcoin },
    { id: 'spot', label: 'Spot', icon: TrendingUp },
    { id: 'p2p', label: 'P2P', icon: Users },
    { id: 'convert', label: 'Convert', icon: ArrowDownUp },
    { id: 'futures', label: 'Futures', icon: BarChart3 },
    { id: 'earn', label: 'Earn', icon: Percent },
    { id: 'launchpad', label: 'Launchpad', icon: Rocket },
    { id: 'copy', label: 'Copy Trade', icon: Copy },
  ];

  return (
    <div className="container mx-auto px-4 py-6">
      <Helmet><title>Exchange — PalmCacia</title><meta name="description" content="PalmCacia's exchange: spot crypto trading with order book, market, limit and stop orders." /><link rel="canonical" href={`${window.location.origin}/exchange`} /></Helmet>
      <p className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
        Venue notice: Spot USD pairs execute on Alpaca Sandbox (paper). P2P, Futures,
        Earn, Launchpad and Copy Trade run on the PalmCacia simulated market — no real
        assets move there.
      </p>
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="overflow-x-auto pb-2">
          <TabsList className="inline-flex w-auto min-w-full md:w-full">
            {tabs.map(tab => (
              <TabsTrigger 
                key={tab.id} 
                value={tab.id}
                className="flex items-center gap-2 px-4"
              >
                <tab.icon className="h-4 w-4" />
                <span className="hidden sm:inline">{tab.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <div className="mt-6 space-y-6">
          <TabsContent value="wallet">
            <WalletOverview />
          </TabsContent>

          <TabsContent value="onchain">
            <CryptoOnchainPanel />
          </TabsContent>

          <TabsContent value="spot">
            <SpotTrading />
          </TabsContent>

          <TabsContent value="p2p">
            <P2PTrading />
          </TabsContent>

          <TabsContent value="convert">
            <ConvertSwap />
          </TabsContent>

          <TabsContent value="futures">
            <FuturesTrading />
          </TabsContent>

          <TabsContent value="earn">
            <EarnStaking />
          </TabsContent>

          <TabsContent value="launchpad">
            <Launchpad />
          </TabsContent>

          <TabsContent value="copy">
            <CopyTradingSystem />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
};

export default Exchange;
