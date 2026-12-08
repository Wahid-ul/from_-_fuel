alter table public.profiles
  add column if not exists username text not null default 'Member',
  add column if not exists activity_mode text not null default 'gym',
  add column if not exists experience_mode text not null default 'training';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_activity_mode_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_activity_mode_check
      check (activity_mode in ('gym', 'rest'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_experience_mode_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_experience_mode_check
      check (experience_mode in ('training', 'everyday'));
  end if;
end;
$$;

update public.profiles as profile
set username = coalesce(
  nullif(auth_user.raw_user_meta_data ->> 'username', ''),
  nullif(split_part(auth_user.email, '@', 1), ''),
  'Member'
)
from auth.users as auth_user
where profile.id = auth_user.id
  and profile.username = 'Member';

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  activity_type text not null check (activity_type in ('walking', 'cycling', 'running', 'strength', 'yoga', 'chores', 'stairs', 'dancing', 'other')),
  duration_minutes integer not null check (duration_minutes between 1 and 1440),
  calories_burned integer not null check (calories_burned >= 0),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

alter table public.activity_logs
  drop constraint if exists activity_logs_activity_type_check;
alter table public.activity_logs
  add constraint activity_logs_activity_type_check
  check (activity_type in ('walking', 'cycling', 'running', 'strength', 'yoga', 'chores', 'stairs', 'dancing', 'other'));

create or replace function public.set_activity_log_expiration()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.expires_at := new.created_at + interval '3 days';
  return new;
end;
$$;

drop trigger if exists activity_logs_set_expiration on public.activity_logs;
create trigger activity_logs_set_expiration
  before insert on public.activity_logs
  for each row execute function public.set_activity_log_expiration();

create index if not exists activity_logs_user_created_idx
  on public.activity_logs (user_id, created_at desc);
create index if not exists activity_logs_expiration_idx
  on public.activity_logs (expires_at);

alter table public.activity_logs enable row level security;

drop policy if exists "Users can read their own activities" on public.activity_logs;
create policy "Users can read their own activities"
  on public.activity_logs for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can create their own activities" on public.activity_logs;
create policy "Users can create their own activities"
  on public.activity_logs for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own activities" on public.activity_logs;
create policy "Users can delete their own activities"
  on public.activity_logs for delete to authenticated
  using (auth.uid() = user_id);

grant usage on schema public to authenticated;
grant select, insert, delete on public.activity_logs to authenticated;

create or replace function public.delete_expired_meal_data()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from storage.objects
  where bucket_id = 'meal-photos'
    and created_at <= now() - interval '3 days';

  delete from public.meal_logs where expires_at <= now();
  delete from public.activity_logs where expires_at <= now();
end;
$$;

create extension if not exists pg_cron;

do $$
begin
  if not exists (select 1 from cron.job where jobname = 'delete-expired-meal-data') then
    perform cron.schedule(
      'delete-expired-meal-data',
      '*/15 * * * *',
      'select public.delete_expired_meal_data()'
    );
  end if;
end;
$$;
