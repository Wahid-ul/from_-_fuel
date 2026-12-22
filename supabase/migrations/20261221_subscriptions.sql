-- Subscription plans: free / pro / max backed by Razorpay.
-- Plan is stored on profiles for fast gating; subscriptions table tracks billing state.
-- Run order: after 20261210_dietitian_portal.sql and the food table migrations.

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan text not null check (plan in ('pro', 'max')),
  status text not null default 'created'
    check (status in ('created', 'authenticated', 'active', 'pending', 'halted', 'cancelled', 'completed', 'expired')),
  razorpay_subscription_id text unique,
  razorpay_customer_id text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists subscriptions_user_id_idx on public.subscriptions (user_id);

alter table public.subscriptions enable row level security;
drop policy if exists "Users can read their own subscriptions" on public.subscriptions;
create policy "Users can read their own subscriptions"
  on public.subscriptions for select to authenticated
  using (auth.uid() = user_id);

revoke all on table public.subscriptions from anon;
grant select on table public.subscriptions to authenticated;

-- Plan column on profiles. Webhook/service role is the only writer.
alter table public.profiles add column if not exists plan text not null default 'free';
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_plan_check'
  ) then
    alter table public.profiles
      add constraint profiles_plan_check check (plan in ('free', 'pro', 'max'));
  end if;
end $$;

-- Food suggestion tables are a paid feature (pro+).
drop policy if exists "Authenticated users can read food items" on public.food_items;
create policy "Paid users can read food items"
  on public.food_items for select to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.plan in ('pro', 'max')
    )
  );

drop policy if exists "Authenticated users can read food ingredients" on public.food_ingredients;
create policy "Paid users can read food ingredients"
  on public.food_ingredients for select to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.plan in ('pro', 'max')
    )
  );

-- Dietitian progress sharing is a max-plan feature.
drop policy if exists "Users can share progress with an active dietitian" on public.dietitian_assignments;
create policy "Users can share progress with an active dietitian"
  on public.dietitian_assignments for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.plan = 'max'
    )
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
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.plan = 'max'
    )
    and exists (
      select 1 from public.dietitian_directory d
      where d.user_id = dietitian_id and d.is_active
    )
  );
