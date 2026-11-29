import { Link } from "react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  usePrimaryAccount,
  formatAccountMoney,
  accountLabel,
} from "@/hooks/usePrimaryAccount";

/**
 * PrimaryAccountSummary — compact balance header shared by Home and the
 * Portfolio page so both screens always show the same account, the same
 * total balance and the same buying power, read from the one primary
 * `trading_accounts` row (see usePrimaryAccount).
 */
export default function PrimaryAccountSummary({ showTradeLink = false }: { showTradeLink?: boolean }) {
  const { account, totalBalance, buyingPower, currency, isDemo, isLoading, isError, refetch } =
    usePrimaryAccount();

  if (isLoading) {
    return (
      <div className="rounded-lg border border-border bg-card p-4 sm:p-5" aria-label="Loading account summary">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="mt-3 h-9 w-48" />
        <Skeleton className="mt-3 h-4 w-56" />
      </div>
    );
  }

  if (isError || !account) {
    return (
      <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
        <p className="text-sm text-foreground">We couldn't load your account balance just now.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {accountLabel(account)} · {currency}
            {isDemo ? " · Paper trading — not real money" : ""}
          </p>
          <p className="pt-1 text-3xl font-bold tabular-nums text-foreground">
            {formatAccountMoney(totalBalance, currency)}
          </p>
          <p className="pt-1 text-sm text-muted-foreground">
            Available to trade (buying power):{" "}
            <span className="font-medium tabular-nums text-foreground">
              {formatAccountMoney(buyingPower, currency)}
            </span>
          </p>
        </div>
        {showTradeLink && (
          <Button variant="outline" size="sm" asChild>
            <Link to="/trading-accounts">View accounts</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
