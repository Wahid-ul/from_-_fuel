-- Owner review decisions and confirmed-email activation for dietitian access.
-- Run after 20261210_dietitian_portal.sql.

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
  v_has_role boolean;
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

  -- Applications stay pending until an owner approves them; email confirmation
  -- alone never grants dietitian access.
  if v_application_status <> 'approved' then
    return;
  end if;

  select exists (
    select 1 from public.app_roles r
    where r.user_id = p_user_id and r.role = 'dietitian'
  ) into v_has_role;

  insert into public.app_roles (user_id, role)
  values (p_user_id, 'dietitian')
  on conflict (user_id, role) do nothing;

  if not v_has_role then
    insert into public.user_notifications (user_id, notification_type, title, body)
    values (
      p_user_id,
      'dietitian_application',
      'Dietitian access activated',
      'Your email is confirmed and your application is approved. Dietitian admin access is active. Users must choose to share their progress with you before you can view it.'
    );
  end if;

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
  if tg_op = 'INSERT'
    and new.raw_user_meta_data ->> 'request_dietitian' = 'true' then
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
  end if;

  -- When any account confirms its email, activate dietitian access if an
  -- owner already approved its application. This also covers applicants who
  -- applied from the profile page without signup metadata.
  if tg_op = 'UPDATE'
    and old.email_confirmed_at is null
    and new.email_confirmed_at is not null
    and exists (
      select 1 from public.dietitian_applications a
      where a.user_id = new.id and a.application_status = 'approved'
    ) then
    perform public.activate_confirmed_dietitian(new.id);
  end if;
  return new;
end;
$$;

revoke all on function public.capture_dietitian_application() from public, anon, authenticated;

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

  -- Activate only when the application is already owner-approved; a pending
  -- application must wait for owner review even if the email is confirmed.
  select email_confirmed_at is not null
  into v_email_confirmed
  from auth.users
  where id = v_user_id;
  if v_email_confirmed then
    perform public.activate_confirmed_dietitian(v_user_id);
  end if;
end;
$$;

revoke all on function public.request_dietitian_access(text, text) from public, anon;
grant execute on function public.request_dietitian_access(text, text) to authenticated;

create or replace function public.owner_decide_dietitian_application(p_user_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email_confirmed boolean;
begin
  if not exists (
    select 1 from public.app_roles r
    where r.user_id = auth.uid() and r.role = 'owner'
  ) then
    raise exception 'Only an owner can review dietitian applications.';
  end if;

  update public.dietitian_applications
  set application_status = case when p_approve then 'approved' else 'rejected' end,
      decided_at = now(),
      decided_by = auth.uid()
  where user_id = p_user_id
    and application_status = 'pending';
  if not found then
    raise exception 'No pending dietitian application exists for this account.';
  end if;

  if p_approve then
    select email_confirmed_at is not null
    into v_email_confirmed
    from auth.users
    where id = p_user_id;
    -- If the applicant has not confirmed their email yet, the
    -- email_confirmed_at trigger activates access once they do.
    if v_email_confirmed then
      perform public.activate_confirmed_dietitian(p_user_id);
    end if;
  else
    insert into public.user_notifications (user_id, notification_type, title, body)
    values (
      p_user_id,
      'dietitian_application',
      'Dietitian application declined',
      'Your dietitian application was not approved. You can submit a revised application from Profile & progress.'
    );
  end if;
end;
$$;

revoke all on function public.owner_decide_dietitian_application(uuid, boolean) from public, anon;
grant execute on function public.owner_decide_dietitian_application(uuid, boolean) to authenticated;

-- Backfill: grant access to applicants whose application is already approved
-- and whose email is already confirmed but who never received the role.
do $$
declare
  v_applicant record;
begin
  for v_applicant in
    select a.user_id
    from public.dietitian_applications a
    join auth.users u on u.id = a.user_id
    where a.application_status = 'approved'
      and u.email_confirmed_at is not null
      and not exists (
        select 1 from public.app_roles r
        where r.user_id = a.user_id and r.role = 'dietitian'
      )
  loop
    perform public.activate_confirmed_dietitian(v_applicant.user_id);
  end loop;
end;
$$;
