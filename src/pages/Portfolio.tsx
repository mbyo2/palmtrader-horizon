import { useProtectedRoute } from "@/hooks/useProtectedRoute";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import DemoPortfolio from "@/components/Portfolio/DemoPortfolio";
import DemoStorePortfolio from "@/components/Portfolio/DemoStorePortfolio";
import EnhancedOrderHistory from "@/components/Trading/EnhancedOrderHistory";
import RecurringInvestments from "@/components/Trading/RecurringInvestments";
import WalletManager from "@/components/Trading/WalletManager";
import { ConnectionStatusIndicator } from "@/components/Trading/ConnectionStatusIndicator";
import { TradingErrorBoundary } from "@/components/ErrorBoundary/TradingErrorBoundary";
import TradingModeSwitch from "@/components/Trading/TradingModeSwitch";
import QuickTradePanel from "@/components/Trading/QuickTradePanel";
import AdvancedTradingForm from "@/components/Trading/AdvancedTradingForm";
import PositionSizer from "@/components/Trading/PositionSizer";
import RiskMetricsPanel from "@/components/Trading/RiskMetricsPanel";
import AccountTypeSelector from "@/components/Trading/AccountTypeSelector";
import ZambianPortfolio from "@/components/Portfolio/ZambianPortfolio";
import TradingAccountsList from "@/components/Trading/TradingAccountsList";
import RealTimeChart from "@/components/Trading/RealTimeChart";
import StockSelector from "@/components/Trading/StockSelector";
import { useTradingAccount } from "@/hooks/useTradingAccount";
import { useRealTimePrice } from "@/hooks/useRealTimePrice";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Plus, LayoutGrid, LineChart } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import DemoModeBanner from "@/components/Trading/DemoModeBanner";
import LiveModeNotice from "@/components/Trading/LiveModeNotice";
import { useAuth } from "@/hooks/useAuth";
import { isDemoSync, DEMO_USER_ID } from "@/services/demo/DemoBackend";
import PrimaryAccountSummary from "@/components/Dashboard/PrimaryAccountSummary";

const PortfolioContent = () => {
  const { user } = useAuth();
  const { activeAccount, isLoading: isAccountLoading, isDemo } = useTradingAccount();
  // The portfolio must read from the SAME venue trades execute on:
  // - signed-out demo → the local demo store (DemoBackend demo mode);
  // - signed-in → Alpaca broker sandbox read-backs (US) / LuSE paper (ZM).
  // The old code keyed this off the trading account's demo flag, which sent
  // signed-out visitors to the Alpaca/LuSE edge functions — calls that can
  // never succeed without a session, so demo trades never appeared here.
  const demoBackend = !user || user.id === DEMO_USER_ID || isDemoSync();
  const [selectedSymbol, setSelectedSymbol] = useState("AAPL");
  const { price: currentSymbolPrice } = useRealTimePrice(selectedSymbol);
  const [showAccountSelector, setShowAccountSelector] = useState(false);
  const [tradingView, setTradingView] = useState<'quick' | 'advanced'>('quick');
  const [market, setMarket] = useState<'us' | 'zm'>('us');

  if (isAccountLoading) {
    return (
      <div className="container py-6 flex items-center justify-center">
        <div className="animate-pulse space-y-4 w-full max-w-md">
          <div className="h-8 bg-muted rounded w-3/4 mx-auto" />
          <div className="h-32 bg-muted rounded" />
          <div className="h-24 bg-muted rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="container py-4 sm:py-6 space-y-4 sm:space-y-6 px-3 sm:px-4">
      {/* Demo/Live Banner */}
      <DemoModeBanner />

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-bold">Portfolio & Trading</h1>
        <div className="flex items-center gap-2">
          <ConnectionStatusIndicator />
          <Dialog open={showAccountSelector} onOpenChange={setShowAccountSelector}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Plus className="h-4 w-4 mr-2" />
                New Account
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
              <AccountTypeSelector onAccountCreated={() => setShowAccountSelector(false)} />
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Account summary — same primary trading_accounts row, same totals
          as Home (usePrimaryAccount), so the two screens always agree. */}
      <PrimaryAccountSummary showTradeLink />

      {/* Account Mode Switcher */}
      <TradingModeSwitch />

      <Tabs defaultValue="trading" className="space-y-4 sm:space-y-6">
        <TabsList className="grid w-full grid-cols-5 h-auto gap-1">
          <TabsTrigger value="trading" className="text-xs sm:text-sm px-1 sm:px-3">Trading</TabsTrigger>
          <TabsTrigger value="portfolio" className="text-xs sm:text-sm px-1 sm:px-3">Portfolio</TabsTrigger>
          <TabsTrigger value="accounts" className="text-xs sm:text-sm px-1 sm:px-3">Accounts</TabsTrigger>
          <TabsTrigger value="wallet" className="text-xs sm:text-sm px-1 sm:px-3">Wallet</TabsTrigger>
          <TabsTrigger value="history" className="text-xs sm:text-sm px-1 sm:px-3">History</TabsTrigger>
        </TabsList>

        {/* Trading Tab */}
        <TabsContent value="trading" className="space-y-6 sm:space-y-8 mt-4">
          {!isDemo && <LiveModeNotice />}
          <TradingErrorBoundary>
            {/* Stock Selector */}
            <StockSelector symbol={selectedSymbol} onSymbolChange={setSelectedSymbol} />

            {/* Real-time Chart */}
            <RealTimeChart symbol={selectedSymbol} height={350} />

            {/* Trading View Toggle */}
            <div className="flex items-center gap-2">
              <Button
                variant={tradingView === 'quick' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setTradingView('quick')}
              >
                <LayoutGrid className="h-4 w-4 mr-2" />
                Quick Trade
              </Button>
              <Button
                variant={tradingView === 'advanced' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setTradingView('advanced')}
              >
                <LineChart className="h-4 w-4 mr-2" />
                Advanced
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
              {/* Main Trading Panel */}
              <div className="lg:col-span-2 space-y-6">
                {tradingView === 'quick' ? (
                  <QuickTradePanel symbol={selectedSymbol} />
                ) : (
                  <AdvancedTradingForm />
                )}
              </div>

              {/* Risk Management Sidebar */}
              <div className="space-y-6">
                <PositionSizer currentPrice={currentSymbolPrice ?? 0} symbol={selectedSymbol} />
                <RiskMetricsPanel />
              </div>
            </div>
          </TradingErrorBoundary>
        </TabsContent>

        {/* Portfolio Tab */}
        <TabsContent value="portfolio" className="space-y-6 sm:space-y-8 mt-4">
          <div className="flex items-center gap-2">
            <Button
              variant={market === 'zm' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setMarket('zm')}
            >
              🇿🇲 Zambia
            </Button>
            <Button
              variant={market === 'us' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setMarket('us')}
            >
              🇺🇸 United States
            </Button>
          </div>

          {demoBackend ? (
            <DemoStorePortfolio market={market} />
          ) : market === 'zm' ? (
            <TradingErrorBoundary>
              <ZambianPortfolio />
            </TradingErrorBoundary>
          ) : (
            <TradingErrorBoundary>
              <DemoPortfolio />
            </TradingErrorBoundary>
          )}
        </TabsContent>

        {/* Accounts Tab */}
        <TabsContent value="accounts" className="space-y-4 sm:space-y-6 mt-4">
          <TradingAccountsList 
            onOpenNewAccount={() => setShowAccountSelector(true)}
          />
        </TabsContent>

        {/* Wallet Tab */}
        <TabsContent value="wallet" className="space-y-4 sm:space-y-6 mt-4">
          <WalletManager />
        </TabsContent>

        {/* History Tab */}
        <TabsContent value="history" className="space-y-4 sm:space-y-6 mt-4">
          <TradingErrorBoundary>
            <EnhancedOrderHistory />
          </TradingErrorBoundary>
        </TabsContent>
      </Tabs>
    </div>
  );
};

const Portfolio = () => {
  const { isLoading } = useProtectedRoute();

  if (isLoading) {
    return (
      <div className="container py-6" aria-label="Loading portfolio">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-56 rounded bg-muted" />
          <div className="h-28 rounded bg-muted" />
          <div className="h-40 rounded bg-muted" />
        </div>
      </div>
    );
  }

  return <PortfolioContent />;
};

export default Portfolio;
