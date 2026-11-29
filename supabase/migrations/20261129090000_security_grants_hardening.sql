-- Security hardening 2026-11-29 (applied live first via Management API, filed here for drift discipline).
-- Finding: blanket table privileges — anon AND authenticated held the full privilege set
-- (SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER) on every public table.
-- TRUNCATE is not subject to RLS, so the privilege layer bypassed row security entirely;
-- anon also held grants on sensitive tables (api_keys, bank_accounts, crypto_wallet_seeds).
-- Fix: strip the never-used-by-PostgREST privileges, confine anon to the genuinely public
-- read tables (exactly those with anon/public SELECT policies), and remove authenticated
-- access to the encrypted seed store (service_role only; RLS already had no client policies).

REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT ON public.account_type_configs, public.launchpad_projects, public.luse_listings,
  public.market_data, public.market_news, public.staking_products, public.technical_indicators,
  public.trading_pairs TO anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE ALL ON public.crypto_wallet_seeds FROM authenticated;

-- Admin RPCs were executable by PUBLIC/anon. All three gate internally on is_admin(auth.uid()),
-- but EXECUTE is now confined to authenticated (admin UI) + service_role as defence in depth.
REVOKE EXECUTE ON FUNCTION public.review_kyc_application(uuid, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_auth_config() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_table_rls_status() FROM PUBLIC, anon;
