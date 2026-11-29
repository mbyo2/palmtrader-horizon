-- First-visit rebuild (2026-11-29):
-- 1) handle_new_user now carries the sign-up form's first_name / last_name /
--    phone_number (auth user metadata) into account_details, so data entered
--    at sign-up is saved to the profile instead of being dropped.
-- 2) complete_onboarding() RPC: the onboarding wizard's final step used to
--    UPDATE account_details directly and set account_status='active', which
--    the privilege-escalation guard trigger rejects for pending accounts —
--    so "Start Trading" failed for every genuinely new user. Activation on
--    completing onboarding is a legitimate server-side transition, so it now
--    happens inside this SECURITY DEFINER function, scoped to auth.uid().
--    The guard trigger stays in place for direct table updates.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  insert into public.account_details (id, first_name, last_name, phone_number)
  values (
    new.id,
    nullif(new.raw_user_meta_data ->> 'first_name', ''),
    nullif(new.raw_user_meta_data ->> 'last_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone_number', '')
  )
  on conflict (id) do nothing;
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$function$;

create or replace function public.complete_onboarding(
  p_first_name text,
  p_last_name text,
  p_phone_number text,
  p_date_of_birth date,
  p_tax_id text,
  p_country text,
  p_address text
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  update public.account_details
  set first_name = p_first_name,
      last_name = p_last_name,
      phone_number = p_phone_number,
      date_of_birth = p_date_of_birth,
      tax_id = nullif(p_tax_id, ''),
      country = nullif(p_country, ''),
      address = nullif(p_address, ''),
      onboarding_completed = true,
      account_status = 'active',
      updated_at = now()
  where id = v_uid;

  if not found then
    raise exception 'Account details not found for caller';
  end if;
end;
$function$;

revoke execute on function public.complete_onboarding(text, text, text, date, text, text, text) from public, anon;
grant execute on function public.complete_onboarding(text, text, text, date, text, text, text) to authenticated;
