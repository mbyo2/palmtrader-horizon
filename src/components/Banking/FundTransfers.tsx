import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { ArrowDownUp, Plus } from "lucide-react";
import AddBankAccountForm from "./AddBankAccountForm";

type BankAccount = {
  id: string;
  bank_name: string;
  account_number: string;
  account_name: string;
  is_verified: boolean | null;
};

const FundTransfers = () => {
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<"deposit" | "withdrawal">("deposit");
  const [bankAccountId, setBankAccountId] = useState("");
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [step, setStep] = useState<"details" | "review">("details");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const fetchAccounts = useCallback(async () => {
    const { data } = await supabase
      .from("bank_accounts")
      .select("id, bank_name, account_number, account_name, is_verified")
      .order("created_at", { ascending: false });
    setAccounts(data || []);
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const selected = accounts.find(a => a.id === bankAccountId);
  const timing = direction === "deposit" ? "1–2 business days" : "1–3 business days";

  const handleTransfer = async () => {
    if (step === "details") {
      setStep("review");
      return;
    }
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast({
          title: "Please sign in",
          description: "Sign in again, then start this transfer.",
          variant: "destructive",
        });
        return;
      }

      const { data, error } = await supabase.functions.invoke('banking', {
        body: {
          action: 'processTransfer',
          data: {
            amount: parseFloat(amount),
            bankAccountId,
            direction,
          }
        }
      });

      if (error) throw error;

      toast({
        title: "Transfer started",
        description: `Your ${direction} of $${amount} has been started. Reference: ${data?.transfer?.transaction_ref ?? "see your transfer history"}. Expected in ${timing}.`,
      });

      setAmount("");
      setBankAccountId("");
      setStep("details");
    } catch {
      toast({
        title: "Transfer didn't go through",
        description: "No money has moved. Check the details and try again — if it keeps failing, please contact support.",
        variant: "destructive",
      });
      setStep("details");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="p-6">
      <div className="flex items-center gap-2 mb-6">
        <ArrowDownUp className="h-5 w-5" />
        <h2 className="text-xl font-semibold">Fund Transfers</h2>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Transfer Type</label>
          <Select
            value={direction}
            onValueChange={(value: "deposit" | "withdrawal") => { setDirection(value); setStep("details"); }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select transfer type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="deposit">Deposit</SelectItem>
              <SelectItem value="withdrawal">Withdrawal</SelectItem>
            </SelectContent>
          </Select>
          <p className="mt-1 text-xs text-muted-foreground">
            {direction === "deposit"
              ? "Deposits are in test mode through DPO: no real money is taken. No fee; expected within 1–2 business days."
              : "No fee; expected within 1–3 business days."}
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Amount</label>
          <Input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Enter amount"
            min="0"
            step="0.01"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Bank Account</label>
          {accounts.length === 0 && !showAdd ? (
            <div className="space-y-3 rounded-lg border p-4">
              <p className="text-sm">
                You haven't added a bank account yet. Add one here and carry on with
                this {direction} straight away.
              </p>
              <Button onClick={() => setShowAdd(true)}>
                <Plus className="mr-2 h-4 w-4" /> Add bank account
              </Button>
            </div>
          ) : (
            <>
              {accounts.length > 0 && (
                <Select value={bankAccountId} onValueChange={setBankAccountId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select bank account" />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.bank_name} — ending {account.account_number.slice(-4)}
                        {account.is_verified ? "" : " — Pending verification"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {(showAdd || accounts.length === 0) ? (
                <div className="mt-3 rounded-lg border p-4">
                  <AddBankAccountForm
                    onCancel={accounts.length > 0 ? () => setShowAdd(false) : undefined}
                    onAdded={(account) => {
                      setShowAdd(false);
                      setBankAccountId(account.id);
                      fetchAccounts();
                    }}
                  />
                </div>
              ) : (
                <Button type="button" variant="outline" className="mt-3" onClick={() => setShowAdd(true)}>
                  <Plus className="mr-2 h-4 w-4" /> Add another bank account
                </Button>
              )}
            </>
          )}
        </div>

        {step === "review" && selected && (
          <dl className="divide-y rounded-lg border">
            {[
              [direction === "deposit" ? "Deposit to" : "Withdraw to", `${selected.bank_name} account ending ${selected.account_number.slice(-4)}`],
              ["Amount", `$${Number(amount || 0).toFixed(2)}`],
              ["Fee", "No fee"],
              ["Expected timing", timing],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-4 px-4 py-3">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="text-sm font-medium text-right">{value}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="flex gap-2">
          {step === "review" && (
            <Button variant="outline" className="flex-1" onClick={() => setStep("details")} disabled={loading}>
              Back
            </Button>
          )}
          <Button
            onClick={handleTransfer}
            className="flex-1"
            disabled={!amount || !bankAccountId || loading}
          >
            {loading ? "Processing…" : step === "review" ? `Confirm ${direction}` : `Review ${direction}`}
          </Button>
        </div>
      </div>
    </Card>
  );
};

export default FundTransfers;
