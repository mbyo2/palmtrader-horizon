import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useWallet } from "@/hooks/useWallet";
import { ArrowUpCircle, ArrowDownCircle, CreditCard, Smartphone, Loader2, Plus, FlaskConical } from "lucide-react";
import { toast } from "sonner";
import AddBankAccountForm from "./AddBankAccountForm";
import AddMobileMoneyForm from "./AddMobileMoneyForm";

interface BankAccount {
  id: string;
  bank_name: string;
  account_number: string;
  account_name: string;
  is_verified: boolean;
  is_primary: boolean;
}

interface MobileMoneyAccount {
  id: string;
  provider: string;
  phone_number: string;
  account_name: string;
  is_verified: boolean;
  is_primary: boolean;
}

type Rail = "bank" | "mobile";
type Step = "details" | "review";

/** Never surface raw system text to the user — always a plain next step. */
function friendlyFailure(action: string): string {
  return `Your ${action} didn't go through. No money has moved. Check the details and try again — if it keeps failing, please contact support.`;
}

const providerLabel = (provider: string) =>
  provider === "MTN_MOBILE_MONEY" ? "MTN Mobile Money"
  : provider === "AIRTEL_MONEY" ? "Airtel Money"
  : provider === "ZAMTEL_KWACHA" ? "Zamtel Kwacha"
  : provider;

const FundTransferInterface = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { balances, refreshBalances, deposit, withdraw } = useWallet();
  const [transferType, setTransferType] = useState<"deposit" | "withdraw">("deposit");
  const [rail, setRail] = useState<Rail>("bank");
  const [amount, setAmount] = useState("");
  const [selectedBankAccount, setSelectedBankAccount] = useState("");
  const [selectedMobileAccount, setSelectedMobileAccount] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [step, setStep] = useState<Step>("details");
  const [showAddBank, setShowAddBank] = useState(false);
  const [showAddMobile, setShowAddMobile] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const usdBalance = balances.find(b => b.currency === 'USD');
  const cashBalance = usdBalance?.available ?? 0;

  // All of the user's accounts — verified AND pending. Filtering to verified
  // only was the dead end: a new user could never withdraw, and had nowhere
  // in this flow to add an account.
  const { data: bankAccounts = [], isLoading: bankLoading } = useQuery({
    queryKey: ["bankAccounts", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('bank_accounts')
        .select('*')
        .eq('user_id', user.id)
        .order('is_primary', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as BankAccount[];
    },
    enabled: !!user,
  });

  const { data: mobileAccounts = [], isLoading: mobileLoading } = useQuery({
    queryKey: ["mobileAccounts", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('mobile_money_accounts')
        .select('*')
        .eq('user_id', user.id)
        .order('is_primary', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as MobileMoneyAccount[];
    },
    enabled: !!user,
  });

  const selectedBank = bankAccounts.find(a => a.id === selectedBankAccount);
  const selectedMobile = mobileAccounts.find(a => a.id === selectedMobileAccount);
  const selectedAccount = rail === "bank" ? selectedBank : selectedMobile;
  const parsedAmount = parseFloat(amount);
  const amountValid = !isNaN(parsedAmount) && parsedAmount > 0;
  const overBalance = transferType === "withdraw" && amountValid && parsedAmount > cashBalance;

  const destinationLabel = rail === "bank"
    ? selectedBank ? `${selectedBank.bank_name} account ending ${selectedBank.account_number.slice(-4)} (${selectedBank.account_name})` : ""
    : selectedMobile ? `${providerLabel(selectedMobile.provider)} ${selectedMobile.phone_number} (${selectedMobile.account_name})` : "";

  const expectedTiming = transferType === "deposit"
    ? "Straight away, in test mode"
    : selectedAccount && !selectedAccount.is_verified
      ? "Held until the account is verified, then 1–3 business days"
      : "1–3 business days";

  const goToReview = () => {
    setFormError(null);
    if (!amountValid) {
      setFormError("Please enter an amount greater than 0.");
      return;
    }
    if (overBalance) {
      setFormError(`That is more than your available balance of $${cashBalance.toFixed(2)}. Lower the amount to continue.`);
      return;
    }
    if (!selectedAccount) {
      setFormError(rail === "bank"
        ? "Please choose a bank account — or add one below, it only takes a moment."
        : "Please choose a mobile money account — or add one below, it only takes a moment.");
      return;
    }
    setStep("review");
  };

  const handleConfirm = async () => {
    if (!user || !selectedAccount || !amountValid) return;
    const actionLabel = transferType === "deposit" ? "deposit" : "withdrawal";
    setIsProcessing(true);
    setFormError(null);

    try {
      // Withdrawal to an account that is still pending verification: save the
      // request as pending and move NO money yet. Claiming it completed, or
      // debiting the wallet now, would both be untrue.
      if (transferType === "withdraw" && !selectedAccount.is_verified) {
        if (rail === "bank") {
          const { error } = await supabase.from('fund_transfers').insert({
            user_id: user.id,
            bank_account_id: selectedBankAccount,
            amount: parsedAmount,
            direction: 'withdrawal',
            status: 'pending'
          });
          if (error) throw error;
        } else {
          const { error } = await supabase.from('mobile_money_transactions').insert({
            user_id: user.id,
            account_id: selectedMobileAccount,
            amount: parsedAmount,
            type: 'withdrawal',
            status: 'pending'
          });
          if (error) throw error;
        }
        toast.success("Withdrawal request saved. It will be processed once your account is verified — no money has left your account yet.");
        setAmount("");
        setStep("details");
        return;
      }

      const result = transferType === "deposit"
        ? await deposit(parsedAmount)
        : await withdraw(parsedAmount);
      if (!result.success) throw new Error("wallet");

      if (rail === "bank") {
        const { error } = await supabase.from('fund_transfers').insert({
          user_id: user.id,
          bank_account_id: selectedBankAccount,
          amount: parsedAmount,
          direction: transferType === "deposit" ? 'deposit' : 'withdrawal',
          status: transferType === 'deposit' ? 'completed' : 'pending'
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.from('mobile_money_transactions').insert({
          user_id: user.id,
          account_id: selectedMobileAccount,
          amount: parsedAmount,
          type: transferType === "deposit" ? 'deposit' : 'withdrawal',
          status: transferType === 'deposit' ? 'completed' : 'pending'
        });
        if (error) throw error;
      }

      await refreshBalances();
      queryClient.invalidateQueries({ queryKey: ["walletBalances"] });

      toast.success(
        transferType === 'deposit'
          ? `Test deposit of $${parsedAmount.toFixed(2)} added to your balance.`
          : `Withdrawal request of $${parsedAmount.toFixed(2)} submitted — expect it in 1–3 business days.`
      );
      setAmount("");
      setStep("details");
    } catch {
      setFormError(friendlyFailure(actionLabel));
      setStep("details");
    } finally {
      setIsProcessing(false);
    }
  };

  const reviewRows: Array<[string, string]> = [
    [transferType === "deposit" ? "Deposit to" : "Withdraw to", destinationLabel],
    ["Amount", amountValid ? `$${parsedAmount.toFixed(2)}` : "—"],
    ["Fee", "No fee"],
    [transferType === "deposit" ? "Total added to your balance" : "Total leaving your account",
      amountValid ? `$${parsedAmount.toFixed(2)}` : "—"],
    ["Expected timing", expectedTiming],
    ...(selectedAccount && !selectedAccount.is_verified
      ? [["Account status", "Pending verification"] as [string, string]]
      : []),
  ];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Account Balance</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-center py-4">
            ${cashBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-center text-muted-foreground">Available for trading</div>
        </CardContent>
      </Card>

      {/* Honest mode banner: this deposit rail (DPO) runs in test mode today.
          One plain sentence, up front — not buried in small print. */}
      <Alert>
        <FlaskConical className="h-4 w-4" />
        <AlertTitle>Deposits are in test mode</AlertTitle>
        <AlertDescription>
          Deposits on PalmCacia currently run in test mode through DPO, our card payment
          provider: no real money is taken from your card or account, and the funds added
          are test funds for trying the platform. Withdrawal requests are recorded and
          reviewed — they are not paid out while deposits are in test mode.
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Fund Transfer</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs value={transferType} onValueChange={(value) => { setTransferType(value as "deposit" | "withdraw"); setStep("details"); setFormError(null); }}>
            <TabsList className="grid grid-cols-2 mb-6">
              <TabsTrigger value="deposit" className="flex items-center gap-2">
                <ArrowDownCircle className="h-4 w-4" />
                Deposit
              </TabsTrigger>
              <TabsTrigger value="withdraw" className="flex items-center gap-2">
                <ArrowUpCircle className="h-4 w-4" />
                Withdraw
              </TabsTrigger>
            </TabsList>

            {formError && (
              <Alert variant="destructive" className="mb-4">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            {step === "review" ? (
              <div className="space-y-4">
                <p className="font-medium">
                  Check the details before you confirm — nothing moves until you do.
                </p>
                <dl className="divide-y rounded-lg border">
                  {reviewRows.map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-4 px-4 py-3">
                      <dt className="text-sm text-muted-foreground">{label}</dt>
                      <dd className="text-sm font-medium text-right">{value}</dd>
                    </div>
                  ))}
                </dl>
                {transferType === "deposit" && (
                  <p className="text-sm text-muted-foreground">
                    This is a test-mode deposit through DPO — no real money will be taken.
                  </p>
                )}
                {transferType === "withdraw" && selectedAccount && !selectedAccount.is_verified && (
                  <p className="text-sm text-muted-foreground">
                    This account is still pending verification, so confirming saves your
                    request only. No money leaves your account until the account is verified.
                  </p>
                )}
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setStep("details")} disabled={isProcessing} className="flex-1">
                    Back
                  </Button>
                  <Button onClick={handleConfirm} disabled={isProcessing} className="flex-1">
                    {isProcessing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {transferType === "deposit" ? "Confirm test deposit" : "Confirm withdrawal"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <Label htmlFor="amount">Amount (USD)</Label>
                  <Input
                    id="amount"
                    type="number"
                    step="0.01"
                    min="0"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Enter amount"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    {transferType === "deposit"
                      ? "Test mode: there is no deposit fee and no set deposit limit. Test funds appear straight away."
                      : `No withdrawal fee. You can withdraw up to your available balance of $${cashBalance.toFixed(2)}.`}
                  </p>
                  {overBalance && (
                    <p className="mt-1 text-sm text-destructive">
                      That is more than your available balance of ${cashBalance.toFixed(2)}.
                    </p>
                  )}
                </div>

                <Tabs value={rail} onValueChange={(v) => setRail(v as Rail)} className="space-y-4">
                  <TabsList className="grid grid-cols-2">
                    <TabsTrigger value="bank" className="flex items-center gap-2">
                      <CreditCard className="h-4 w-4" />
                      Bank Transfer
                    </TabsTrigger>
                    <TabsTrigger value="mobile" className="flex items-center gap-2">
                      <Smartphone className="h-4 w-4" />
                      Mobile Money
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="bank" className="space-y-4">
                    {bankLoading ? (
                      <p className="text-sm text-muted-foreground">Loading your bank accounts…</p>
                    ) : bankAccounts.length === 0 && !showAddBank ? (
                      <div className="space-y-3 rounded-lg border p-4">
                        <p className="text-sm">
                          You haven't added a bank account yet. Add one here — it takes a
                          moment, and you can carry on with this {transferType} straight away.
                        </p>
                        <Button onClick={() => setShowAddBank(true)}>
                          <Plus className="mr-2 h-4 w-4" /> Add bank account
                        </Button>
                      </div>
                    ) : (
                      <>
                        {bankAccounts.length > 0 && (
                          <div>
                            <Label htmlFor="bankAccount">Bank account</Label>
                            <Select value={selectedBankAccount} onValueChange={setSelectedBankAccount}>
                              <SelectTrigger id="bankAccount">
                                <SelectValue placeholder="Choose bank account" />
                              </SelectTrigger>
                              <SelectContent>
                                {bankAccounts.map((account) => (
                                  <SelectItem key={account.id} value={account.id}>
                                    {account.bank_name} — ending {account.account_number.slice(-4)}
                                    {account.is_primary ? " (Primary)" : ""}
                                    {account.is_verified ? "" : " — Pending verification"}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {selectedBank && !selectedBank.is_verified && (
                              <p className="mt-1 text-xs text-muted-foreground">
                                This account is pending verification. You can continue — a
                                withdrawal to it will be held until verification is complete.
                              </p>
                            )}
                          </div>
                        )}
                        {showAddBank || bankAccounts.length === 0 ? (
                          <div className="rounded-lg border p-4">
                            <AddBankAccountForm
                              onCancel={bankAccounts.length > 0 ? () => setShowAddBank(false) : undefined}
                              onAdded={(account) => {
                                queryClient.invalidateQueries({ queryKey: ["bankAccounts", user?.id] });
                                setSelectedBankAccount(account.id);
                                setShowAddBank(false);
                              }}
                            />
                          </div>
                        ) : (
                          <Button variant="outline" onClick={() => setShowAddBank(true)}>
                            <Plus className="mr-2 h-4 w-4" /> Add another bank account
                          </Button>
                        )}
                      </>
                    )}
                  </TabsContent>

                  <TabsContent value="mobile" className="space-y-4">
                    {mobileLoading ? (
                      <p className="text-sm text-muted-foreground">Loading your mobile money accounts…</p>
                    ) : mobileAccounts.length === 0 && !showAddMobile ? (
                      <div className="space-y-3 rounded-lg border p-4">
                        <p className="text-sm">
                          You haven't added a mobile money account yet. Add one here — it
                          takes a moment, and you can carry on with this {transferType} straight away.
                        </p>
                        <Button onClick={() => setShowAddMobile(true)}>
                          <Plus className="mr-2 h-4 w-4" /> Add mobile money account
                        </Button>
                      </div>
                    ) : (
                      <>
                        {mobileAccounts.length > 0 && (
                          <div>
                            <Label htmlFor="mobileAccount">Mobile money account</Label>
                            <Select value={selectedMobileAccount} onValueChange={setSelectedMobileAccount}>
                              <SelectTrigger id="mobileAccount">
                                <SelectValue placeholder="Choose mobile money account" />
                              </SelectTrigger>
                              <SelectContent>
                                {mobileAccounts.map((account) => (
                                  <SelectItem key={account.id} value={account.id}>
                                    {providerLabel(account.provider)} — {account.phone_number}
                                    {account.is_primary ? " (Primary)" : ""}
                                    {account.is_verified ? "" : " — Pending verification"}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {selectedMobile && !selectedMobile.is_verified && (
                              <p className="mt-1 text-xs text-muted-foreground">
                                This account is pending verification. You can continue — a
                                withdrawal to it will be held until verification is complete.
                              </p>
                            )}
                          </div>
                        )}
                        {showAddMobile || mobileAccounts.length === 0 ? (
                          <div className="rounded-lg border p-4">
                            <AddMobileMoneyForm
                              onCancel={mobileAccounts.length > 0 ? () => setShowAddMobile(false) : undefined}
                              onAdded={(account) => {
                                queryClient.invalidateQueries({ queryKey: ["mobileAccounts", user?.id] });
                                setSelectedMobileAccount(account.id);
                                setShowAddMobile(false);
                              }}
                            />
                          </div>
                        ) : (
                          <Button variant="outline" onClick={() => setShowAddMobile(true)}>
                            <Plus className="mr-2 h-4 w-4" /> Add another mobile money account
                          </Button>
                        )}
                      </>
                    )}
                  </TabsContent>
                </Tabs>

                <Button onClick={goToReview} disabled={!amount || isProcessing} className="w-full">
                  Review {transferType === "deposit" ? "deposit" : "withdrawal"}
                </Button>
              </div>
            )}
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};

export default FundTransferInterface;
