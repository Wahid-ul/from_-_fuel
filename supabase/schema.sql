create extension if not exists pg_cron;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null default 'Member',
  activity_mode text not null default 'gym',
  experience_mode text not null default 'training',
  calories integer not null default 2100 check (calories > 0),
  protein integer not null default 145 check (protein > 0),
  carbs integer not null default 220 check (carbs > 0),
  fat integer not null default 65 check (fat > 0),
  updated_at timestamptz not null default now()
);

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
end;
$$;

do $$
begin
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

alter table public.profiles enable row level security;
create policy "Users can read their own profile"
  on public.profiles for select to authenticated using (auth.uid() = id);
create policy "Users can create their own profile"
  on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "Users can update their own profile"
  on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

create table if not exists public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  calories integer not null check (calories >= 0),
  protein numeric(7, 1) not null check (protein >= 0),
  carbs numeric(7, 1) not null check (carbs >= 0),
  fat numeric(7, 1) not null check (fat >= 0),
  photo_path text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create or replace function public.set_meal_log_expiration()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.expires_at := new.created_at + interval '3 days';
  return new;
end;
$$;

drop trigger if exists meal_logs_set_expiration on public.meal_logs;
create trigger meal_logs_set_expiration
  before insert on public.meal_logs
  for each row execute function public.set_meal_log_expiration();

create index if not exists meal_logs_user_created_idx on public.meal_logs (user_id, created_at desc);
create index if not exists meal_logs_expiration_idx on public.meal_logs (expires_at);
alter table public.meal_logs enable row level security;
create policy "Users can read their own meals"
  on public.meal_logs for select to authenticated using (auth.uid() = user_id);
create policy "Users can create their own meals"
  on public.meal_logs for insert to authenticated with check (auth.uid() = user_id);
create policy "Users can delete their own meals"
  on public.meal_logs for delete to authenticated using (auth.uid() = user_id);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  activity_type text not null check (activity_type in ('walking', 'cycling', 'running', 'strength', 'yoga', 'chores', 'stairs', 'dancing', 'other')),
  duration_minutes integer not null check (duration_minutes between 1 and 1440),
  calories_burned integer not null check (calories_burned >= 0),
  workout_details jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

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

create index if not exists activity_logs_user_created_idx on public.activity_logs (user_id, created_at desc);
create index if not exists activity_logs_expiration_idx on public.activity_logs (expires_at);
alter table public.activity_logs enable row level security;
create policy "Users can read their own activities"
  on public.activity_logs for select to authenticated using (auth.uid() = user_id);
create policy "Users can create their own activities"
  on public.activity_logs for insert to authenticated with check (auth.uid() = user_id);
create policy "Users can delete their own activities"
  on public.activity_logs for delete to authenticated using (auth.uid() = user_id);

grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.meal_logs to authenticated;
grant select, insert, delete on public.activity_logs to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('meal-photos', 'meal-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Users can upload their own meal photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users can read their own meal photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users can delete their own meal photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = auth.uid()::text);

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
