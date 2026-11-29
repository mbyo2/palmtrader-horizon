import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Smartphone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import AddMobileMoneyForm from "./AddMobileMoneyForm";

interface MobileMoneyAccount {
  id: string;
  account_name: string;
  phone_number: string;
  provider: string;
  is_primary: boolean;
  is_verified: boolean;
}

const providerLabel = (provider: string) =>
  provider === "MTN_MOBILE_MONEY" ? "MTN Mobile Money"
  : provider === "AIRTEL_MONEY" ? "Airtel Money"
  : provider === "ZAMTEL_KWACHA" ? "Zamtel Kwacha"
  : provider;

const MobileMoneyManagement = () => {
  const [accounts, setAccounts] = useState<MobileMoneyAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const fetchAccounts = useCallback(async () => {
    setLoadError(false);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data, error } = await supabase
        .from("mobile_money_accounts")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      setAccounts(data || []);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  return (
    <Card className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Smartphone className="h-5 w-5" />
          Mobile Money Accounts
        </h2>
        <Button onClick={() => setShowForm(!showForm)}>
          {showForm ? "Cancel" : "Add Account"}
        </Button>
      </div>

      {showForm && (
        <div className="mb-6 rounded-lg border p-4">
          <AddMobileMoneyForm
            onCancel={() => setShowForm(false)}
            onAdded={() => {
              setShowForm(false);
              fetchAccounts();
            }}
          />
        </div>
      )}

      <div className="space-y-4">
        {loading ? (
          <p>Loading mobile money accounts…</p>
        ) : loadError ? (
          <Alert variant="destructive">
            <AlertDescription>
              We couldn't load your mobile money accounts. Check your connection and try again.
              <Button variant="outline" size="sm" className="ml-3" onClick={fetchAccounts}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : accounts.length === 0 ? (
          <div className="space-y-3">
            <p className="text-muted-foreground">
              No mobile money accounts linked yet. Add one to enable deposits and withdrawals.
            </p>
            {!showForm && (
              <Button onClick={() => setShowForm(true)}>Add mobile money account</Button>
            )}
          </div>
        ) : (
          accounts.map((account) => (
            <div
              key={account.id}
              className="flex items-center justify-between p-4 rounded-lg bg-background/50 border"
            >
              <div className="flex items-center gap-3">
                <Smartphone className="h-5 w-5" />
                <div>
                  <p className="font-medium">{providerLabel(account.provider)}</p>
                  <p className="text-sm text-muted-foreground">
                    {account.account_name} — {account.phone_number}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {account.is_verified ? (
                  <Badge>Verified</Badge>
                ) : (
                  <Badge variant="secondary">Pending verification</Badge>
                )}
                {account.is_primary && <Badge variant="outline">Primary</Badge>}
              </div>
            </div>
          ))
        )}
      </div>
    </Card>
  );
};

export default MobileMoneyManagement;
