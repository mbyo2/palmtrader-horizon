import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { MobileMoneyService } from "@/services/MobileMoneyService";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export interface AddedMobileMoneyAccount {
  id: string;
  provider: string;
  phone_number: string;
  account_name: string;
  is_verified: boolean;
  is_primary: boolean;
}

interface Props {
  /** Called with the saved account so the caller can select it and continue its flow. */
  onAdded?: (account: AddedMobileMoneyAccount) => void;
  onCancel?: () => void;
}

/**
 * Inline create-on-missing mobile money form.
 *
 * Saves straight to public.mobile_money_accounts (provider, phone_number,
 * account_name). Nothing verifies the number instantly, so it is saved with
 * is_verified = false and labelled "Pending verification".
 */
export default function AddMobileMoneyForm({ onAdded, onCancel }: Props) {
  const providers = MobileMoneyService.getProviders();
  const [provider, setProvider] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!provider) {
      setError("Please choose your mobile money network.");
      return;
    }
    const digits = phoneNumber.replace(/[\s+]/g, "");
    if (!/^\d{9,15}$/.test(digits)) {
      setError("Please check the mobile number — enter the number registered for mobile money, including the country code if you have it.");
      return;
    }
    if (accountName.trim().length < 2) {
      setError("Please enter the name registered on the mobile money account.");
      return;
    }

    setSaving(true);
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        setError("Please sign in again, then add your mobile money account.");
        return;
      }

      const { count } = await supabase
        .from("mobile_money_accounts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userData.user.id);

      const { data, error: insertError } = await supabase
        .from("mobile_money_accounts")
        .insert({
          user_id: userData.user.id,
          provider,
          phone_number: phoneNumber.trim(),
          account_name: accountName.trim(),
          is_verified: false,
          is_primary: !count,
        })
        .select("id, provider, phone_number, account_name, is_verified, is_primary")
        .single();

      if (insertError || !data) {
        setError("We couldn't save this mobile money account. It may already be added — check the list above, or check the details and try again.");
        return;
      }

      toast.success("Mobile money account added — it is pending verification.");
      onAdded?.(data as AddedMobileMoneyAccount);
    } catch {
      setError("We couldn't save this mobile money account. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center gap-2">
        <p className="font-medium">Add a mobile money account</p>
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
        <Label htmlFor="add-mm-provider">Mobile money network</Label>
        <Select value={provider} onValueChange={setProvider}>
          <SelectTrigger id="add-mm-provider">
            <SelectValue placeholder="Choose your network" />
          </SelectTrigger>
          <SelectContent>
            {providers.map((p) => (
              <SelectItem key={p.id} value={p.name}>
                {p.displayName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="add-mm-phone">Mobile number</Label>
        <Input
          id="add-mm-phone"
          type="tel"
          value={phoneNumber}
          onChange={(e) => setPhoneNumber(e.target.value)}
          placeholder="+260 97 123 4567"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="add-mm-name">Name on the account</Label>
        <Input
          id="add-mm-name"
          value={accountName}
          onChange={(e) => setAccountName(e.target.value)}
          placeholder="e.g. Jane Banda"
          autoComplete="name"
        />
      </div>

      <div className="flex gap-2">
        <Button type="submit" disabled={saving} className="flex-1">
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {saving ? "Saving…" : "Save mobile money account"}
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
