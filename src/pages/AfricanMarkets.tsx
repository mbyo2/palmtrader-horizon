import { Helmet } from "react-helmet-async";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AfricanMarketOverview from "@/components/African/AfricanMarketOverview";
import GovernmentSecurities from "@/components/African/GovernmentSecurities";
import MobileMoneyForm from "@/components/Banking/MobileMoneyForm";
import CommodityTrading from "@/components/African/CommodityTrading";

const AfricanMarkets = () => {
  return (
    <div className="container py-6">
      <Helmet><title>African Markets — PalmCacia</title><meta name="description" content="Zambian (LuSE) and other African market access on PalmCacia. African markets are simulated at this stage while a LuSE partnership is in talks." /><link rel="canonical" href={`${window.location.origin}/african-markets`} /></Helmet>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">African Markets</h1>
          <p className="text-muted-foreground">
            Access local African markets, government securities, and mobile money services
          </p>
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
            Simulated market: Zambian (LuSE) and other African markets on PalmCacia are
            simulated at this stage — a LuSE partnership is in talks and has not been
            signed. Prices and yields shown here are illustrative, and no real
            securities are bought or sold.
          </p>
        </div>

        <Tabs defaultValue="overview" className="space-y-6">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="overview">Market Overview</TabsTrigger>
            <TabsTrigger value="securities">Government Securities</TabsTrigger>
            <TabsTrigger value="mobile-money">Mobile Money</TabsTrigger>
            <TabsTrigger value="commodities">Commodities</TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <AfricanMarketOverview />
          </TabsContent>

          <TabsContent value="securities">
            <GovernmentSecurities />
          </TabsContent>

          <TabsContent value="mobile-money">
            <div className="max-w-md mx-auto">
              <MobileMoneyForm />
            </div>
          </TabsContent>

          <TabsContent value="commodities">
            <CommodityTrading />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default AfricanMarkets;
