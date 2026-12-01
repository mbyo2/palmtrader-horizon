
import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router';
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster"
import { Toaster as SonnerToaster } from "@/components/ui/sonner"
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { ThemeProvider } from "next-themes";
import Navbar from '@/components/Navbar';
import MobileTabBar from '@/components/Navigation/MobileTabBar';
import Footer from '@/components/Footer';
import PullToRefresh from './components/Mobile/PullToRefresh';
import SwipeNavigation from './components/Mobile/SwipeNavigation';
import { usePullToRefresh } from './hooks/usePullToRefresh';
import { useIsMobile } from './hooks/use-mobile';
import { TradingAccountProvider } from '@/hooks/useTradingAccount';
import Index from '@/pages/Index';
import Markets from '@/pages/Markets';
import Portfolio from '@/pages/Portfolio';
import Watchlist from '@/pages/Watchlist';
import Crypto from '@/pages/Crypto';
import IPO from '@/pages/IPO';
import AfricanMarkets from '@/pages/AfricanMarkets';
import Admin from '@/pages/Admin';
import Auth from '@/pages/Auth';
import Settings from '@/pages/Settings';
import AccountSettings from '@/pages/AccountSettings';
import Help from '@/pages/Help';
import Banking from '@/pages/Banking';
import ErrorBoundary from '@/components/ErrorBoundary';
import KYC from "@/pages/KYC";
import Verification from "@/pages/Verification";
import Profile from "@/pages/Profile";
import Transfers from "@/pages/Transfers";
import NotFound from "@/pages/NotFound";
import IPODetails from "@/pages/IPODetails";
import Onboarding from "@/pages/Onboarding";
import PWASettings from "@/pages/PWASettings";
import { APIService } from '@/services/APIService';
import NotificationsProvider from '@/components/Notifications/NotificationsProvider';
import AccessibilityProvider from '@/components/Accessibility/AccessibilityProvider';
import OrderProcessorInitializer from '@/components/OrderProcessorInitializer';
import About from '@/pages/About';
import Contact from '@/pages/Contact';
import Terms from '@/pages/Terms';
import Cookies from '@/pages/Cookies';
import Privacy from '@/pages/Privacy';
import Compliance from '@/pages/Compliance';
import OptionsTrading from '@/pages/OptionsTrading';
import MobileTrade from '@/pages/MobileTrade';
import TradingAccounts from '@/pages/TradingAccounts';
import Exchange from '@/pages/Exchange';
import Research from '@/pages/Research';
import Alerts from '@/pages/Alerts';
import { setupGlobalErrorHandlers } from '@/utils/errorHandling';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      retry: 2,
    },
  },
});

function AppContent() {
  const { handleRefresh } = usePullToRefresh();
  const isMobile = useIsMobile();
  const { session } = useAuth();

  // NAVBAR-GATE FIX (2026-12-01): the bottom tab bar is signed-in shell
  // chrome — it renders app nav (Home/Markets/Trade/Portfolio/Wallet) on
  // every page, including the public landing, at mobile widths. Show it
  // only with a real live session, same gate as the Navbar; the pb-16
  // spacer that makes room for it goes with it.
  const content = (
    <div className={`min-h-screen bg-background text-foreground transition-colors duration-300 ${session ? "pb-16 lg:pb-0" : ""}`}>
      <Navbar />
      <main className="flex-1" id="main">
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/markets" element={<Markets />} />
          <Route path="/portfolio" element={<Portfolio />} />
          <Route path="/watchlist" element={<Watchlist />} />
          <Route path="/crypto" element={<Crypto />} />
          <Route path="/exchange" element={<Exchange />} />
          <Route path="/research" element={<Research />} />
          <Route path="/ipo" element={<IPO />} />
          <Route path="/ipo/:id" element={<IPODetails />} />
          <Route path="/african-markets" element={<AfricanMarkets />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/banking" element={<Banking />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/kyc" element={<KYC />} />
          <Route path="/verification" element={<Verification />} />
          <Route path="/compliance" element={<Compliance />} />
          <Route path="/options-trading" element={<OptionsTrading />} />
          <Route path="/trading-accounts" element={<TradingAccounts />} />
          <Route path="/trade/:symbol" element={<MobileTrade />} />
          {/* Redirects for legacy routes */}
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/cookies" element={<Cookies />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/transfers" element={<Transfers />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/account-settings" element={<AccountSettings />} />
          <Route path="/pwa-settings" element={<PWASettings />} />
          <Route path="/help" element={<Help />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      {session && <MobileTabBar />}
      <Toaster />
      {/* Sonner toaster: most of the app (incl. all trading surfaces) reports
          through `toast` from "sonner". It was never mounted, so every one of
          those success/error messages rendered nowhere — the root cause of
          trades appearing to "silently do nothing". */}
      <SonnerToaster />
      <OrderProcessorInitializer />
    </div>
  );

  if (isMobile) {
    return (
      <SwipeNavigation>
        <PullToRefresh onRefresh={handleRefresh}>
          {content}
        </PullToRefresh>
      </SwipeNavigation>
    );
  }

  return content;
}

function App() {
  // Initialize services on app mount
  React.useEffect(() => {
    APIService.initialize();
    
    // Set up global error handling
    const cleanup = setupGlobalErrorHandlers();
    
    return cleanup;
  }, []);

  return (
    <ThemeProvider attribute="class" defaultTheme="dark">
      <BrowserRouter>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <TradingAccountProvider>
              <AccessibilityProvider>
                <NotificationsProvider>
                  <ErrorBoundary>
                    <AppContent />
                  </ErrorBoundary>
                </NotificationsProvider>
              </AccessibilityProvider>
            </TradingAccountProvider>
          </AuthProvider>
        </QueryClientProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
