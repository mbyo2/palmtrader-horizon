-- Wave 2 swarm fixes (2026-11-30) — PalmCacia.
--
-- F-02: `wallets` had no usable UPDATE policy live (only INSERT + SELECT),
--   so deposits/withdrawals could never move money (PATCH -> 200 []).
--   The repo's old "System can update wallets" policy (USING (true)) was
--   never applied live and would have let any authenticated user update ANY
--   wallet, so it is replaced by a scoped own-wallet-only policy.
--   The INSERT-only zeroing trigger (zero_user_inserted_wallet_balances) is
--   untouched: users still cannot mint a balance at insert; updates move
--   money only through the app's deposit/withdraw flows (test mode).
-- F-05: `mobile_money_accounts` had no verification guard, unlike the bank
--   rail (protect_bank_account_verification). The same function is attached
--   here so a user can never self-verify (INSERT forces false, UPDATE keeps
--   the old value) unless service_role or an admin acts.
-- F-03 (provenance): `fund_transfers` is a live-only table (no repo
--   migration created it). This file records its live shape — columns,
--   CHECKs, RLS — so the repo now matches live (live is truth: 76 live
--   migrations vs 41 repo files at Wave-1 start). CREATE TABLE IF NOT
--   EXISTS + DROP/CREATE policies make it a no-op where live already has it.
-- F-17 (support): no schema change needed — the orders mirror sync runs
--   server-side in the alpaca-broker edge function (service_role), so no
--   new user UPDATE policy on `orders` is required.

-- ---------------------------------------------------------------- F-02 --
DROP POLICY IF EXISTS "System can update wallets" ON public.wallets;
DROP POLICY IF EXISTS "Users can update their own wallets" ON public.wallets;
CREATE POLICY "Users can update their own wallets"
ON public.wallets
FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- ---------------------------------------------------------------- F-05 --
DROP TRIGGER IF EXISTS protect_mobile_money_account_verification_trg
  ON public.mobile_money_accounts;
CREATE TRIGGER protect_mobile_money_account_verification_trg
BEFORE INSERT OR UPDATE ON public.mobile_money_accounts
FOR EACH ROW
EXECUTE FUNCTION public.protect_bank_account_verification();

-- ------------------------------------------------- F-03 provenance ----
CREATE TABLE IF NOT EXISTS public.fund_transfers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id),
  bank_account_id UUID NOT NULL REFERENCES public.bank_accounts(id),
  amount NUMERIC NOT NULL,
  direction VARCHAR NOT NULL
    CHECK (direction IN ('deposit', 'withdrawal')),
  status VARCHAR NOT NULL
    CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  transaction_ref VARCHAR,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.fund_transfers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can create their own pending transfers"
  ON public.fund_transfers;
CREATE POLICY "Users can create their own pending transfers"
ON public.fund_transfers
FOR INSERT
WITH CHECK (auth.uid() = user_id AND status = 'pending');

DROP POLICY IF EXISTS "Users can view their own transfers"
  ON public.fund_transfers;
CREATE POLICY "Users can view their own transfers"
ON public.fund_transfers
FOR SELECT
USING (auth.uid() = user_id);

-- Scoped Data API grants (Oct-30 grant rule): authenticated only, never anon.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fund_transfers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wallets TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mobile_money_accounts TO authenticated;
