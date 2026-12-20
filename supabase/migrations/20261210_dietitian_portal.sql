create table if not exists public.app_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'dietitian')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

alter table public.app_roles enable row level security;
drop policy if exists "Users can read their own app roles" on public.app_roles;
create policy "Users can read their own app roles"
  on public.app_roles for select to authenticated using (auth.uid() = user_id);

create table if not exists public.dietitian_applications (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null check (char_length(full_name) between 2 and 100),
  credential text not null check (char_length(credential) between 2 and 300),
  application_status text not null default 'pending'
    check (application_status in ('pending', 'approved', 'rejected')),
  submitted_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null
);

alter table public.dietitian_applications enable row level security;
drop policy if exists "Applicants and owners can read dietitian applications" on public.dietitian_applications;
create policy "Applicants and owners can read dietitian applications"
  on public.dietitian_applications for select to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.app_roles r
      where r.user_id = auth.uid() and r.role = 'owner'
    )
  );

create table if not exists public.dietitian_directory (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  is_active boolean not null default true,
  approved_at timestamptz not null default now()
);

alter table public.dietitian_directory enable row level security;
drop policy if exists "Authenticated users can view active dietitians" on public.dietitian_directory;
create policy "Authenticated users can view active dietitians"
  on public.dietitian_directory for select to authenticated using (is_active);

create table if not exists public.dietitian_assignments (
  user_id uuid primary key references auth.users (id) on delete cascade,
  dietitian_id uuid not null references public.dietitian_directory (user_id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists dietitian_assignments_dietitian_idx
  on public.dietitian_assignments (dietitian_id);

alter table public.dietitian_assignments enable row level security;
drop policy if exists "Users and their dietitians can view assignments" on public.dietitian_assignments;
create policy "Users and their dietitians can view assignments"
  on public.dietitian_assignments for select to authenticated
  using (
    auth.uid() = user_id
    or (
      auth.uid() = dietitian_id
      and exists (
        select 1 from public.app_roles r
        where r.user_id = auth.uid() and r.role = 'dietitian'
      )
    )
  );
drop policy if exists "Users can share progress with an active dietitian" on public.dietitian_assignments;
create policy "Users can share progress with an active dietitian"
  on public.dietitian_assignments for insert to authenticated
  with check (
    auth.uid() = user_id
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
      select 1 from public.dietitian_directory d
      where d.user_id = dietitian_id and d.is_active
    )
  );
drop policy if exists "Users can revoke progress sharing" on public.dietitian_assignments;
create policy "Users can revoke progress sharing"
  on public.dietitian_assignments for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Assigned dietitians can read shared profiles" on public.profiles;
create policy "Assigned dietitians can read shared profiles"
  on public.profiles for select to authenticated
  using (
    exists (
      select 1 from public.dietitian_assignments a
      where a.user_id = profiles.id and a.dietitian_id = auth.uid()
    )
  );

drop policy if exists "Assigned dietitians can read shared meals" on public.meal_logs;
create policy "Assigned dietitians can read shared meals"
  on public.meal_logs for select to authenticated
  using (
    exists (
      select 1 from public.dietitian_assignments a
      where a.user_id = meal_logs.user_id and a.dietitian_id = auth.uid()
    )
  );
drop policy if exists "Assigned dietitians can read shared activities" on public.activity_logs;
create policy "Assigned dietitians can read shared activities"
  on public.activity_logs for select to authenticated
  using (
    exists (
      select 1 from public.dietitian_assignments a
      where a.user_id = activity_logs.user_id and a.dietitian_id = auth.uid()
    )
  );
drop policy if exists "Assigned dietitians can read shared weight check-ins" on public.weight_checkins;
create policy "Assigned dietitians can read shared weight check-ins"
  on public.weight_checkins for select to authenticated
  using (
    exists (
      select 1 from public.dietitian_assignments a
      where a.user_id = weight_checkins.user_id and a.dietitian_id = auth.uid()
    )
  );

create table if not exists public.dietitian_reviews (
  id uuid primary key default gen_random_uuid(),
  dietitian_id uuid not null references auth.users (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  review_date date not null,
  status text not null check (status in ('approved', 'needs_attention')),
  goals_met boolean not null,
  net_calories numeric not null,
  protein numeric not null,
  carbs numeric not null,
  fat numeric not null,
  remark text check (remark is null or char_length(remark) <= 1000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (user_id, review_date)
);

create index if not exists dietitian_reviews_expiration_idx
  on public.dietitian_reviews (expires_at);

alter table public.dietitian_reviews enable row level security;
drop policy if exists "Users and assigned dietitians can read reviews" on public.dietitian_reviews;
create policy "Users and assigned dietitians can read reviews"
  on public.dietitian_reviews for select to authenticated
  using (
    auth.uid() = user_id
    or (
      auth.uid() = dietitian_id
      and exists (
        select 1 from public.dietitian_assignments a
        where a.user_id = dietitian_reviews.user_id
          and a.dietitian_id = auth.uid()
      )
    )
  );

create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  review_id uuid references public.dietitian_reviews (id) on delete cascade,
  notification_type text not null check (notification_type in ('goal_update', 'dietitian_review', 'dietitian_application')),
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 1500),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  read_at timestamptz
);

create index if not exists user_notifications_user_created_idx
  on public.user_notifications (user_id, created_at desc);
create index if not exists user_notifications_expiration_idx
  on public.user_notifications (expires_at);

alter table public.user_notifications enable row level security;
drop policy if exists "Users can read their own notifications" on public.user_notifications;
create policy "Users can read their own notifications"
  on public.user_notifications for select to authenticated
  using (auth.uid() = user_id);

revoke all on table
  public.app_roles,
  public.dietitian_applications,
  public.dietitian_directory,
  public.dietitian_assignments,
  public.dietitian_reviews,
  public.user_notifications
from anon;

grant select on table
  public.app_roles,
  public.dietitian_applications,
  public.dietitian_directory,
  public.dietitian_reviews,
  public.user_notifications
to authenticated;
grant select, insert, update, delete on table public.dietitian_assignments to authenticated;

create or replace function public.set_dietitian_record_expiration()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := now();
  new.expires_at := new.created_at + interval '3 days';
  return new;
end;
$$;

drop trigger if exists dietitian_reviews_set_expiration on public.dietitian_reviews;
create trigger dietitian_reviews_set_expiration
  before insert on public.dietitian_reviews
  for each row execute function public.set_dietitian_record_expiration();
drop trigger if exists user_notifications_set_expiration on public.user_notifications;
create trigger user_notifications_set_expiration
  before insert on public.user_notifications
  for each row execute function public.set_dietitian_record_expiration();

create or replace function public.activate_confirmed_dietitian(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email_confirmed boolean;
  v_full_name text;
  v_application_status text;
begin
  select email_confirmed_at is not null
  into v_email_confirmed
  from auth.users
  where id = p_user_id;
  if not found or not v_email_confirmed then
    raise exception 'Confirm the account email before enabling dietitian access.';
  end if;

  select full_name, application_status
  into v_full_name, v_application_status
  from public.dietitian_applications
  where user_id = p_user_id
  for update;
  if not found then
    raise exception 'No dietitian application exists for this account.';
  end if;

  if v_application_status <> 'approved' then
    update public.dietitian_applications
    set application_status = 'approved',
        decided_at = now(),
        decided_by = null
    where user_id = p_user_id;

    insert into public.user_notifications (user_id, notification_type, title, body)
    values (
      p_user_id,
      'dietitian_application',
      'Dietitian access activated',
      'Your email is confirmed. Dietitian admin access is active. Users must choose to share their progress with you before you can view it.'
    );
  end if;

  insert into public.app_roles (user_id, role)
  values (p_user_id, 'dietitian')
  on conflict (user_id, role) do nothing;
  insert into public.dietitian_directory (user_id, display_name, is_active)
  values (p_user_id, v_full_name, true)
  on conflict (user_id) do update
    set display_name = excluded.display_name, is_active = true;
end;
$$;

revoke all on function public.activate_confirmed_dietitian(uuid) from public, anon, authenticated;

create or replace function public.capture_dietitian_application()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_user_meta_data ->> 'request_dietitian' = 'true' then
    if char_length(btrim(coalesce(new.raw_user_meta_data ->> 'dietitian_full_name', ''))) not between 2 and 100
      or char_length(btrim(coalesce(new.raw_user_meta_data ->> 'dietitian_credential', ''))) not between 2 and 300
      or new.email is null then
      raise exception 'Dietitian applicants must provide a full name, email, and professional credential.';
    end if;
    insert into public.dietitian_applications (user_id, email, full_name, credential)
    values (
      new.id,
      new.email,
      btrim(new.raw_user_meta_data ->> 'dietitian_full_name'),
      btrim(new.raw_user_meta_data ->> 'dietitian_credential')
    )
    on conflict (user_id) do nothing;

    if tg_op = 'UPDATE'
      and old.email_confirmed_at is null
      and new.email_confirmed_at is not null then
      perform public.activate_confirmed_dietitian(new.id);
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.capture_dietitian_application() from public, anon, authenticated;
drop trigger if exists capture_dietitian_application_on_signup on auth.users;
create trigger capture_dietitian_application_on_signup
  after insert on auth.users
  for each row execute function public.capture_dietitian_application();
drop trigger if exists activate_dietitian_after_email_confirmation on auth.users;
create trigger activate_dietitian_after_email_confirmation
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.capture_dietitian_application();

do $$
declare
  v_applicant record;
begin
  for v_applicant in
    select a.user_id
    from public.dietitian_applications a
    join auth.users u on u.id = a.user_id
    where a.application_status in ('pending', 'rejected')
      and u.email_confirmed_at is not null
  loop
    perform public.activate_confirmed_dietitian(v_applicant.user_id);
  end loop;
end;
$$;

create or replace function public.request_dietitian_access(p_full_name text, p_credential text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := auth.jwt() ->> 'email';
  v_email_confirmed boolean;
begin
  if v_user_id is null or v_email is null then
    raise exception 'Sign in with an email account before applying.';
  end if;
  if char_length(btrim(coalesce(p_full_name, ''))) not between 2 and 100 then
    raise exception 'Enter a full name between 2 and 100 characters.';
  end if;
  if char_length(btrim(coalesce(p_credential, ''))) not between 2 and 300 then
    raise exception 'Enter a professional credential or registration detail.';
  end if;
  if exists (
    select 1 from public.app_roles r
    where r.user_id = v_user_id and r.role = 'dietitian'
  ) then
    raise exception 'This account already has dietitian access.';
  end if;

  insert into public.dietitian_applications (user_id, email, full_name, credential)
  values (v_user_id, v_email, btrim(p_full_name), btrim(p_credential))
  on conflict (user_id) do update
    set email = excluded.email,
        full_name = excluded.full_name,
        credential = excluded.credential,
        application_status = 'pending',
        submitted_at = now(),
        decided_at = null,
        decided_by = null
    where public.dietitian_applications.application_status = 'rejected';

  if not found then
    raise exception 'A dietitian application is already pending or approved.';
  end if;

  select email_confirmed_at is not null
  into v_email_confirmed
  from auth.users
  where id = v_user_id;
  if v_email_confirmed then
    perform public.activate_confirmed_dietitian(v_user_id);
  end if;
end;
$$;

drop function if exists public.owner_decide_dietitian_application(uuid, boolean);

create or replace function public.set_shared_nutrition_goals(
  p_user_id uuid,
  p_calories integer,
  p_protein integer,
  p_carbs integer,
  p_fat integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dietitian_name text;
begin
  if not exists (
    select 1 from public.app_roles r
    where r.user_id = auth.uid() and r.role = 'dietitian'
  ) or not exists (
    select 1 from public.dietitian_assignments a
    join public.dietitian_directory d on d.user_id = a.dietitian_id
    where a.user_id = p_user_id and a.dietitian_id = auth.uid() and d.is_active
  ) then
    raise exception 'An active user sharing assignment is required.';
  end if;
  if p_calories is null or p_calories < 1
    or p_protein is null or p_protein < 1
    or p_carbs is null or p_carbs < 1
    or p_fat is null or p_fat < 1 then
    raise exception 'All calorie and macro targets must be positive.';
  end if;

  update public.profiles
  set calories = p_calories, protein = p_protein, carbs = p_carbs, fat = p_fat, updated_at = now()
  where id = p_user_id;
  if not found then
    raise exception 'The shared user profile could not be found.';
  end if;

  select display_name into v_dietitian_name
  from public.dietitian_directory
  where user_id = auth.uid() and is_active;

  insert into public.user_notifications (user_id, notification_type, title, body)
  values (
    p_user_id,
    'goal_update',
    'Nutrition goals updated',
    coalesce(v_dietitian_name, 'Your dietitian') || ' set your daily targets to '
      || p_calories::text || ' kcal, protein ' || p_protein::text || ' g, carbs '
      || p_carbs::text || ' g, and fat ' || p_fat::text || ' g.'
  );
end;
$$;

drop function if exists public.submit_dietitian_review(uuid, date, boolean, text);
create or replace function public.submit_dietitian_review(
  p_user_id uuid,
  p_review_date date,
  p_approve boolean,
  p_remark text default null,
  p_time_zone text default 'UTC'
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_calorie_goal numeric;
  v_protein_goal numeric;
  v_carbs_goal numeric;
  v_fat_goal numeric;
  v_eaten_calories numeric := 0;
  v_activity_calories numeric := 0;
  v_net_calories numeric;
  v_protein numeric := 0;
  v_carbs numeric := 0;
  v_fat numeric := 0;
  v_goals_met boolean;
  v_status text;
  v_review_id uuid;
  v_dietitian_name text;
  v_start timestamptz;
  v_end timestamptz;
  v_remark text := nullif(btrim(coalesce(p_remark, '')), '');
begin
  if not exists (
    select 1 from public.app_roles r
    where r.user_id = auth.uid() and r.role = 'dietitian'
  ) or not exists (
    select 1 from public.dietitian_assignments a
    join public.dietitian_directory d on d.user_id = a.dietitian_id
    where a.user_id = p_user_id and a.dietitian_id = auth.uid() and d.is_active
  ) then
    raise exception 'An active user sharing assignment is required.';
  end if;
  if p_time_zone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names z where z.name = p_time_zone
  ) then
    raise exception 'A valid time zone is required for daily review.';
  end if;
  if p_review_date is null
    or p_review_date < (now() at time zone p_time_zone)::date - 2
    or p_review_date > (now() at time zone p_time_zone)::date then
    raise exception 'Only the last three days can be reviewed.';
  end if;
  if char_length(coalesce(v_remark, '')) > 1000 then
    raise exception 'Remarks must be 1000 characters or fewer.';
  end if;

  select calories, protein, carbs, fat
  into v_calorie_goal, v_protein_goal, v_carbs_goal, v_fat_goal
  from public.profiles where id = p_user_id;
  if not found then
    raise exception 'The shared user profile could not be found.';
  end if;

  v_start := p_review_date::timestamp at time zone p_time_zone;
  v_end := (p_review_date + 1)::timestamp at time zone p_time_zone;
  select coalesce(sum(m.calories), 0),
         coalesce(sum(m.protein), 0),
         coalesce(sum(m.carbs), 0),
         coalesce(sum(m.fat), 0)
  into v_eaten_calories, v_protein, v_carbs, v_fat
  from public.meal_logs m
  where m.user_id = p_user_id
    and m.created_at >= v_start and m.created_at < v_end
    and m.expires_at > now();

  select coalesce(sum(a.calories_burned), 0)
  into v_activity_calories
  from public.activity_logs a
  where a.user_id = p_user_id
    and a.created_at >= v_start and a.created_at < v_end
    and a.expires_at > now();

  v_net_calories := v_eaten_calories - v_activity_calories;
  v_goals_met :=
    v_net_calories between v_calorie_goal * 0.9 and v_calorie_goal * 1.1
    and v_protein between v_protein_goal * 0.9 and v_protein_goal * 1.1
    and v_carbs between v_carbs_goal * 0.9 and v_carbs_goal * 1.1
    and v_fat between v_fat_goal * 0.9 and v_fat_goal * 1.1;

  if p_approve and not v_goals_met then
    raise exception 'This day does not meet all calorie and macro targets within 10 percent.';
  end if;

  v_status := case when p_approve then 'approved' else 'needs_attention' end;
  insert into public.dietitian_reviews (
    dietitian_id, user_id, review_date, status, goals_met,
    net_calories, protein, carbs, fat, remark, expires_at
  )
  values (
    auth.uid(), p_user_id, p_review_date, v_status, v_goals_met,
    v_net_calories, v_protein, v_carbs, v_fat, v_remark, now()
  )
  on conflict (user_id, review_date) do update
    set dietitian_id = excluded.dietitian_id,
        status = excluded.status,
        goals_met = excluded.goals_met,
        net_calories = excluded.net_calories,
        protein = excluded.protein,
        carbs = excluded.carbs,
        fat = excluded.fat,
        remark = excluded.remark,
        created_at = now(),
        expires_at = now() + interval '3 days'
  returning id into v_review_id;

  delete from public.user_notifications where review_id = v_review_id;
  select display_name into v_dietitian_name
  from public.dietitian_directory where user_id = auth.uid();
  insert into public.user_notifications (user_id, review_id, notification_type, title, body)
  values (
    p_user_id,
    v_review_id,
    'dietitian_review',
    case when p_approve then 'Daily goals approved' else 'Dietitian feedback' end,
    coalesce(v_dietitian_name, 'Your dietitian') || ' reviewed '
      || p_review_date::text || ': '
      || case when p_approve then 'your day was approved.' else 'your day needs attention.' end
      || case when v_remark is null then '' else ' Remark: ' || v_remark end
  );

  return v_goals_met;
end;
$$;

create or replace function public.mark_user_notification_read(p_notification_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.user_notifications
  set read_at = coalesce(read_at, now())
  where id = p_notification_id and user_id = auth.uid() and expires_at > now();
  if not found then
    raise exception 'Notification not found or expired.';
  end if;
end;
$$;

revoke all on function public.request_dietitian_access(text, text) from public, anon;
revoke all on function public.set_shared_nutrition_goals(uuid, integer, integer, integer, integer) from public, anon;
revoke all on function public.submit_dietitian_review(uuid, date, boolean, text, text) from public, anon;
revoke all on function public.mark_user_notification_read(uuid) from public, anon;
grant execute on function public.request_dietitian_access(text, text) to authenticated;
grant execute on function public.set_shared_nutrition_goals(uuid, integer, integer, integer, integer) to authenticated;
grant execute on function public.submit_dietitian_review(uuid, date, boolean, text, text) to authenticated;
grant execute on function public.mark_user_notification_read(uuid) to authenticated;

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
  delete from public.dietitian_reviews where expires_at <= now();
  delete from public.user_notifications where expires_at <= now();
end;
$$;
