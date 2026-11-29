import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import AddBankAccountForm from "./AddBankAccountForm";

interface Props {
  onAdded?: () => void;
}

/**
 * Banking-page card for adding a bank account. The actual form is the shared
 * AddBankAccountForm, which saves the account as "Pending verification" —
 * nothing verifies a bank account instantly, so this never claimed it did
 * (the previous version called a verification step and saved the account as
 * verified on the spot).
 */
export default function BankAccountForm({ onAdded }: Props) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Add Bank Account</CardTitle>
        <CardDescription>
          Link a bank account for deposits and withdrawals. New accounts are
          saved as pending verification.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AddBankAccountForm onAdded={() => onAdded?.()} />
      </CardContent>
    </Card>
  );
}
