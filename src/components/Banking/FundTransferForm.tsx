import { useState, useEffect, useCallback } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import AddBankAccountForm from "./AddBankAccountForm";

const fundTransferSchema = z.object({
  amount: z.string().min(1, "Amount is required")
    .refine((val) => !isNaN(Number(val)), "Amount must be a number")
    .refine((val) => Number(val) > 0, "Amount must be greater than zero"),
  bankAccountId: z.string().min(1, "Please select a bank account"),
});

type FundTransferFormValues = z.infer<typeof fundTransferSchema>;
type BankAccount = {
  id: string;
  bank_name: string;
  account_number: string;
  account_name: string;
  is_verified: boolean | null;
};

export default function FundTransferForm() {
  const [isProcessing, setIsProcessing] = useState(false);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [activeTab, setActiveTab] = useState<"deposit" | "withdrawal">("deposit");
  const [step, setStep] = useState<"details" | "review">("details");
  const [showAdd, setShowAdd] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useForm<FundTransferFormValues>({
    resolver: zodResolver(fundTransferSchema),
    defaultValues: {
      amount: "",
      bankAccountId: "",
    },
  });

  // All accounts, verified and pending — filtering to verified only left new
  // users at a dead end with no way to add an account in this flow.
  const fetchBankAccounts = useCallback(async () => {
    setLoadError(false);
    const { data, error } = await supabase
      .from("bank_accounts")
      .select("id, bank_name, account_number, account_name, is_verified")
      .order("created_at", { ascending: false });

    if (error) {
      setLoadError(true);
      return;
    }
    setBankAccounts(data || []);
  }, []);

  useEffect(() => {
    fetchBankAccounts();
  }, [fetchBankAccounts]);

  const selectedAccount = bankAccounts.find(a => a.id === form.watch("bankAccountId"));
  const amountNumber = Number(form.watch("amount"));
  const timing = activeTab === "deposit" ? "1–2 business days" : "1–3 business days";

  const onSubmit = async (data: FundTransferFormValues) => {
    if (step === "details") {
      setStep("review");
      return;
    }
    setIsProcessing(true);
    setSubmitError(null);
    try {
      const { error } = await supabase.functions.invoke("banking", {
        body: {
          action: "processTransfer",
          data: {
            amount: Number(data.amount),
            bankAccountId: data.bankAccountId,
            direction: activeTab,
          },
        },
      });

      if (error) throw error;

      toast.success(`${activeTab === "deposit" ? "Deposit" : "Withdrawal"} started — expect it in ${timing}.`);
      form.reset();
      setStep("details");
    } catch {
      setSubmitError(
        `Your ${activeTab} didn't go through. No money has moved. Check the details and try again — if it keeps failing, please contact support.`
      );
      setStep("details");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Fund Transfers</CardTitle>
        <CardDescription>
          Deposit funds to or withdraw from your account
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs value={activeTab} onValueChange={(value) => { setActiveTab(value as "deposit" | "withdrawal"); setStep("details"); }}>
          <TabsList className="grid w-full grid-cols-2 mb-6">
            <TabsTrigger value="deposit">Deposit</TabsTrigger>
            <TabsTrigger value="withdrawal">Withdrawal</TabsTrigger>
          </TabsList>

          <TabsContent value="deposit">
            <Alert className="mb-4">
              <AlertDescription>
                Deposits are in test mode through DPO: no real money is taken, and test
                funds are expected within 1–2 business days. There is no deposit fee.
              </AlertDescription>
            </Alert>
          </TabsContent>

          <TabsContent value="withdrawal">
            <Alert className="mb-4">
              <AlertDescription>
                Withdrawals are expected within 1–3 business days. There is no withdrawal fee.
              </AlertDescription>
            </Alert>
          </TabsContent>

          {submitError && (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          )}

          {loadError ? (
            <Alert variant="destructive">
              <AlertDescription>
                We couldn't load your bank accounts. Check your connection and try again.
                <Button variant="outline" size="sm" className="ml-3" onClick={fetchBankAccounts}>
                  Try again
                </Button>
              </AlertDescription>
            </Alert>
          ) : bankAccounts.length === 0 && !showAdd ? (
            <div className="space-y-3 rounded-lg border p-4">
              <p className="text-sm">
                You haven't added a bank account yet. Add one here — it takes a moment,
                and you can carry on with this {activeTab} straight away.
              </p>
              <Button onClick={() => setShowAdd(true)}>
                <Plus className="mr-2 h-4 w-4" /> Add bank account
              </Button>
            </div>
          ) : (
            <>
              {(showAdd || bankAccounts.length === 0) && (
                <div className="mb-4 rounded-lg border p-4">
                  <AddBankAccountForm
                    onCancel={bankAccounts.length > 0 ? () => setShowAdd(false) : undefined}
                    onAdded={(account) => {
                      setShowAdd(false);
                      form.setValue("bankAccountId", account.id);
                      fetchBankAccounts();
                    }}
                  />
                </div>
              )}

              {bankAccounts.length > 0 && step === "review" ? (
                <div className="space-y-4">
                  <p className="font-medium">Check the details before you confirm — nothing moves until you do.</p>
                  <dl className="divide-y rounded-lg border">
                    {[
                      [activeTab === "deposit" ? "Deposit to" : "Withdraw to",
                        selectedAccount ? `${selectedAccount.bank_name} account ending ${selectedAccount.account_number.slice(-4)}` : "—"],
                      ["Amount", isNaN(amountNumber) ? "—" : `$${amountNumber.toFixed(2)}`],
                      ["Fee", "No fee"],
                      ["Expected timing", timing],
                      ...(selectedAccount && !selectedAccount.is_verified
                        ? [["Account status", "Pending verification — a withdrawal will be held until verification is complete"] as [string, string]]
                        : []),
                    ].map(([label, value]) => (
                      <div key={label} className="flex items-center justify-between gap-4 px-4 py-3">
                        <dt className="text-sm text-muted-foreground">{label}</dt>
                        <dd className="text-sm font-medium text-right">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="flex gap-2">
                    <Button variant="outline" className="flex-1" onClick={() => setStep("details")} disabled={isProcessing}>
                      Back
                    </Button>
                    <Button className="flex-1" onClick={form.handleSubmit(onSubmit)} disabled={isProcessing}>
                      {isProcessing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Confirm {activeTab === "deposit" ? "deposit" : "withdrawal"}
                    </Button>
                  </div>
                </div>
              ) : bankAccounts.length > 0 ? (
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                    <FormField
                      control={form.control}
                      name="bankAccountId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Bank account</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select bank account" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {bankAccounts.map((account) => (
                                <SelectItem key={account.id} value={account.id}>
                                  {account.bank_name} — ending {account.account_number.slice(-4)}
                                  {account.is_verified ? "" : " — Pending verification"}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="amount"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Amount</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min="0.01"
                              step="0.01"
                              placeholder="Enter amount"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {!showAdd && (
                      <Button type="button" variant="outline" onClick={() => setShowAdd(true)}>
                        <Plus className="mr-2 h-4 w-4" /> Add another bank account
                      </Button>
                    )}

                    <Button type="submit" disabled={isProcessing} className="w-full">
                      Review {activeTab === "deposit" ? "deposit" : "withdrawal"}
                    </Button>
                  </form>
                </Form>
              ) : null}
            </>
          )}
        </Tabs>
      </CardContent>
    </Card>
  );
}
