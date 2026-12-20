alter table public.profiles
  add column if not exists full_name text,
  add column if not exists date_of_birth date,
  add column if not exists height_cm numeric(5, 1) check (height_cm between 50 and 270),
  add column if not exists weight_kg numeric(5, 1) check (weight_kg between 20 and 300),
  add column if not exists activity_level text check (activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')),
  add column if not exists fitness_goal text check (fitness_goal in ('maintain', 'lose_weight', 'gain_weight', 'build_strength', 'general_fitness'));

create table if not exists public.weight_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  checkin_date date not null default current_date,
  weight_kg numeric(5, 1) not null check (weight_kg between 20 and 300),
  logged_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (user_id, checkin_date)
);

create or replace function public.set_weight_checkin_expiration()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.logged_at := now();
  new.expires_at := new.logged_at + interval '3 days';
  return new;
end;
$$;

drop trigger if exists weight_checkins_set_expiration on public.weight_checkins;
create trigger weight_checkins_set_expiration
  before insert or update on public.weight_checkins
  for each row execute function public.set_weight_checkin_expiration();

create index if not exists weight_checkins_user_date_idx
  on public.weight_checkins (user_id, checkin_date desc);
create index if not exists weight_checkins_expiration_idx
  on public.weight_checkins (expires_at);

alter table public.weight_checkins enable row level security;
drop policy if exists "Users can read their own weight check-ins" on public.weight_checkins;
create policy "Users can read their own weight check-ins"
  on public.weight_checkins for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users can create their own weight check-ins" on public.weight_checkins;
create policy "Users can create their own weight check-ins"
  on public.weight_checkins for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users can update their own weight check-ins" on public.weight_checkins;
create policy "Users can update their own weight check-ins"
  on public.weight_checkins for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users can delete their own weight check-ins" on public.weight_checkins;
create policy "Users can delete their own weight check-ins"
  on public.weight_checkins for delete to authenticated using (auth.uid() = user_id);

grant select, insert, update, delete on public.weight_checkins to authenticated;

create or replace function public.save_weight_checkin(p_weight_kg numeric, p_checkin_date date default current_date)
returns table (checkin_date date, weight_kg numeric, logged_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  saved_date date;
  saved_weight numeric;
  saved_logged_at timestamptz;
begin
  if current_user_id is null then
    raise exception 'Sign in to save a weight check-in.';
  end if;
  if p_weight_kg is null or p_weight_kg < 20 or p_weight_kg > 300 then
    raise exception 'Weight must be between 20 and 300 kg.';
  end if;
  if p_checkin_date < current_date - 1 or p_checkin_date > current_date + 1 then
    raise exception 'A weight check-in can only be saved for today.';
  end if;

  update public.profiles
  set weight_kg = round(p_weight_kg, 1)
  where id = current_user_id;
  if not found then
    raise exception 'Create a profile before saving a weight check-in.';
  end if;

  insert into public.weight_checkins (user_id, checkin_date, weight_kg)
  values (current_user_id, p_checkin_date, round(p_weight_kg, 1))
  on conflict (user_id, checkin_date)
  do update set weight_kg = excluded.weight_kg
  returning public.weight_checkins.checkin_date,
    public.weight_checkins.weight_kg,
    public.weight_checkins.logged_at
  into saved_date, saved_weight, saved_logged_at;

  checkin_date := saved_date;
  weight_kg := saved_weight;
  logged_at := saved_logged_at;
  return next;
end;
$$;

revoke all on function public.save_weight_checkin(numeric, date) from public, anon;
grant execute on function public.save_weight_checkin(numeric, date) to authenticated;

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
  delete from public.weight_checkins where expires_at <= now();
end;
$$;
