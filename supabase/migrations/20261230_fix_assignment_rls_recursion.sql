-- Fix infinite recursion in dietitian_assignments RLS.
-- The insert/update policies query public.profiles for the plan check, while
-- profiles policies query dietitian_assignments -> Postgres detects a cycle.
-- A security definer helper evaluates the plan check without re-entering RLS.

create or replace function public.user_has_plan(required_plan text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.plan = required_plan
  );
$$;

revoke all on function public.user_has_plan(text) from anon;
grant execute on function public.user_has_plan(text) to authenticated;

drop policy if exists "Users can share progress with an active dietitian" on public.dietitian_assignments;
create policy "Users can share progress with an active dietitian"
  on public.dietitian_assignments for insert to authenticated
  with check (
    auth.uid() = user_id
    and public.user_has_plan('max')
    and exists (
      select 1 from public.dietitian_directory d
      where d.user_id = dietitian_id and d.is_active
    )
  );

drop policy if exists "Users can change their dietitian assignment" on public.dietitian_assignments;
create policy "Users can change their dietitian assignment"
  on public.dietitian_assignments for update to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and public.user_has_plan('max')
    and exists (
      select 1 from public.dietitian_directory d
      where d.user_id = dietitian_id and d.is_active
    )
  );
