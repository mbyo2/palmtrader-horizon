import { useQuery } from "@tanstack/react-query";
import { TradingAccountService, type TradingAccount } from "@/services/TradingAccountService";
import { useAuth } from "./useAuth";

/**
 * usePrimaryAccount — THE single account source for Home and Portfolio.
 *
 * Both screens must read the same row of `trading_accounts` so the total
 * balance, the buying power (available_balance of that same row) and the
 * account label/currency can never disagree — the old home read the legacy
 * `portfolio` table instead and showed 0 for a user whose demo trading
 * account held $100,000.
 *
 * Primary-account rule (matches TradingAccountProvider's default):
 * the user's demo account if they have one, otherwise their first account.
 */
export function pickPrimaryAccount(accounts: TradingAccount[]): TradingAccount | null {
  if (!accounts.length) return null;
  return (
    accounts.find((a) => a.account_type === "demo" && a.is_active) ||
    accounts.find((a) => a.account_type === "demo") ||
    accounts.find((a) => a.is_active) ||
    accounts[0]
  );
}

export const primaryAccountQueryKey = (userId?: string) =>
  ["primary-trading-account", userId] as const;

export function usePrimaryAccount() {
  const { user } = useAuth();

  const query = useQuery({
    queryKey: primaryAccountQueryKey(user?.id),
    queryFn: async () => {
      const accounts = await TradingAccountService.getUserAccounts();
      return { accounts, account: pickPrimaryAccount(accounts) };
    },
    enabled: !!user,
    staleTime: 30 * 1000,
  });

  const account = query.data?.account ?? null;

  return {
    account,
    accounts: query.data?.accounts ?? [],
    /** Total balance — `balance` of the primary trading_accounts row. */
    totalBalance: account?.balance ?? null,
    /** Buying power — `available_balance` of the SAME row. Never another source. */
    buyingPower: account?.available_balance ?? null,
    currency: account?.currency ?? "USD",
    isDemo: account?.account_type === "demo",
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function formatAccountMoney(amount: number | null | undefined, currency: string): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "—";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}

export function accountLabel(account: TradingAccount | null): string {
  if (!account) return "Trading account";
  if (account.account_type === "demo") return "Demo account";
  return account.account_name || account.account_type.replace(/_/g, " ");
}
