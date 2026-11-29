import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Building2, CreditCard } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import AddBankAccountForm from "./AddBankAccountForm";

interface BankAccount {
  id: string;
  account_name: string;
  account_number: string;
  bank_name: string;
  branch_code: string | null;
  is_primary: boolean;
  is_verified: boolean;
}

const BankAccountManagement = () => {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const fetchBankAccounts = useCallback(async () => {
    setLoadError(false);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from("bank_accounts")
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
    fetchBankAccounts();
  }, [fetchBankAccounts]);

  return (
    <Card className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Building2 className="h-5 w-5" />
          Bank Accounts
        </h2>
        <Button onClick={() => setShowForm(!showForm)}>
          {showForm ? "Cancel" : "Add Account"}
        </Button>
      </div>

      {showForm && (
        <div className="mb-6 rounded-lg border p-4">
          <AddBankAccountForm
            onCancel={() => setShowForm(false)}
            onAdded={() => {
              setShowForm(false);
              fetchBankAccounts();
            }}
          />
        </div>
      )}

      <div className="space-y-4">
        {loading ? (
          <p>Loading bank accounts…</p>
        ) : loadError ? (
          <Alert variant="destructive">
            <AlertDescription>
              We couldn't load your bank accounts. Check your connection and try again.
              <Button variant="outline" size="sm" className="ml-3" onClick={fetchBankAccounts}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : accounts.length === 0 ? (
          <div className="space-y-3">
            <p className="text-muted-foreground">
              No bank accounts linked yet. Add one to enable deposits and withdrawals.
            </p>
            {!showForm && (
              <Button onClick={() => setShowForm(true)}>Add bank account</Button>
            )}
          </div>
        ) : (
          accounts.map((account) => (
            <div
              key={account.id}
              className="flex items-center justify-between p-4 rounded-lg bg-background/50 border"
            >
              <div className="flex items-center gap-3">
                <CreditCard className="h-5 w-5" />
                <div>
                  <p className="font-medium">{account.bank_name}</p>
                  <p className="text-sm text-muted-foreground">
                    {account.account_name} — ****
                    {account.account_number.slice(-4)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {account.is_verified ? (
                  <Badge>Verified</Badge>
                ) : (
                  <Badge variant="secondary">Pending verification</Badge>
                )}
                {account.is_primary && (
                  <Badge variant="outline">Primary</Badge>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </Card>
  );
};

export default BankAccountManagement;
