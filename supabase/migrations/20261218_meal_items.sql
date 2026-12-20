-- Itemized meal logging: store per-food breakdown on meal logs and add
-- per-food bowl weights to the food database (nullable until curated).

alter table public.meal_logs
  add column if not exists items jsonb;

alter table public.food_items
  add column if not exists bowl_g numeric;
