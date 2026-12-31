-- Temporary login helper: resolve the account email from a registered mobile number.
-- Used by the "sign in with mobile + password" flow until SMS OTP (DLT) is ready.
-- profiles.phone is populated at registration; auth.users holds the email.

create or replace function public.email_for_phone(p_phone text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.email
  from auth.users as u
  join public.profiles as p on p.id = u.id
  where right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 10)
      = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10)
    and p.phone is not null
    and p.phone <> ''
  limit 1;
$$;

revoke all on function public.email_for_phone(text) from public;
grant execute on function public.email_for_phone(text) to anon, authenticated;
