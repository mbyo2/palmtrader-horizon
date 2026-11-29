import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export interface AddedBankAccount {
  id: string;
  bank_name: string;
  account_number: string;
  account_name: string;
  is_verified: boolean;
  is_primary: boolean;
}

interface Props {
  /** Called with the saved account so the caller can select it and continue its flow. */
  onAdded?: (account: AddedBankAccount) => void;
  onCancel?: () => void;
}

/**
 * Inline create-on-missing bank account form.
 *
 * Saves straight to public.bank_accounts (account_name, bank_name,
 * account_number, optional branch_code). Nothing here verifies the account
 * instantly, so it is saved with is_verified = false and labelled
 * "Pending verification" — we never claim an account is verified when it isn't.
 */
export default function AddBankAccountForm({ onAdded, onCancel }: Props) {
  const [accountName, setAccountName] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [branchCode, setBranchCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (accountName.trim().length < 2) {
      setError("Please enter the name on the account, exactly as your bank has it.");
      return;
    }
    if (bankName.trim().length < 2) {
      setError("Please enter the name of your bank.");
      return;
    }
    if (accountNumber.trim().length < 8) {
      setError("Please check the account number — it should be at least 8 characters.");
      return;
    }

    setSaving(true);
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        setError("Please sign in again, then add your bank account.");
        return;
      }

      // First account becomes the primary one.
      const { count } = await supabase
        .from("bank_accounts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userData.user.id);

      const { data, error: insertError } = await supabase
        .from("bank_accounts")
        .insert({
          user_id: userData.user.id,
          account_name: accountName.trim(),
          bank_name: bankName.trim(),
          account_number: accountNumber.trim(),
          branch_code: branchCode.trim() || null,
          is_verified: false,
          is_primary: !count,
        })
        .select("id, bank_name, account_number, account_name, is_verified, is_primary")
        .single();

      if (insertError || !data) {
        setError("We couldn't save this bank account. Check the details and try again.");
        return;
      }

      toast.success("Bank account added — it is pending verification.");
      onAdded?.(data as AddedBankAccount);
    } catch {
      setError("We couldn't save this bank account. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center gap-2">
        <p className="font-medium">Add a bank account</p>
        <Badge variant="secondary">Pending verification after saving</Badge>
      </div>
      <p className="text-sm text-muted-foreground">
        We save the account straight away so you can continue. It will show as
        “Pending verification” until it has been checked — withdrawals to a
        pending account are held until verification is complete, and no money
        leaves your account before then.
      </p>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-2">
        <Label htmlFor="add-bank-account-name">Name on the account</Label>
        <Input
          id="add-bank-account-name"
          value={accountName}
          onChange={(e) => setAccountName(e.target.value)}
          placeholder="e.g. Jane Banda"
          autoComplete="name"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="add-bank-name">Bank name</Label>
        <Input
          id="add-bank-name"
          value={bankName}
          onChange={(e) => setBankName(e.target.value)}
          placeholder="e.g. Zanaco, FNB Zambia, Stanbic"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="add-bank-account-number">Account number</Label>
        <Input
          id="add-bank-account-number"
          value={accountNumber}
          onChange={(e) => setAccountNumber(e.target.value)}
          placeholder="Enter the full account number"
          inputMode="numeric"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="add-bank-branch-code">Branch code (optional)</Label>
        <Input
          id="add-bank-branch-code"
          value={branchCode}
          onChange={(e) => setBranchCode(e.target.value)}
          placeholder="If your bank uses one"
        />
      </div>

      <div className="flex gap-2">
        <Button type="submit" disabled={saving} className="flex-1">
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {saving ? "Saving…" : "Save bank account"}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
