-- One-time owner bootstrap: lets the first account claim the owner role
-- without running manual SQL. Self-disables as soon as any owner exists.
-- Run after 20261210_dietitian_portal.sql.

create or replace function public.owner_setup_available()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select not exists (
    select 1 from public.app_roles r where r.role = 'owner'
  );
$$;

create or replace function public.claim_first_owner()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in before claiming owner access.';
  end if;
  if exists (
    select 1 from public.app_roles r where r.role = 'owner'
  ) then
    raise exception 'An owner account already exists.';
  end if;
  insert into public.app_roles (user_id, role)
  values (auth.uid(), 'owner');
end;
$$;

revoke all on function public.owner_setup_available() from public, anon;
revoke all on function public.claim_first_owner() from public, anon;
grant execute on function public.owner_setup_available() to authenticated;
grant execute on function public.claim_first_owner() to authenticated;
