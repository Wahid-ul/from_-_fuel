alter table public.activity_logs
  add column if not exists workout_details jsonb;
