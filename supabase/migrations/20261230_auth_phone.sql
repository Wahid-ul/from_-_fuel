-- Store the verified phone number on the profile for display/contact purposes.
-- The phone identity itself lives in auth.users.phone (linked via phone_change OTP).
alter table public.profiles add column if not exists phone text;
