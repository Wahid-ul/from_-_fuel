-- INDB food composition reference table for meal-name suggestions.
-- Values are per 100 g edible portion. Run supabase/seed/food_items.sql after this.

create extension if not exists pg_trgm;

create table if not exists public.food_items (
  food_code text primary key,
  recipe_name text not null,
  energy_kcal numeric not null,
  protein_g numeric not null,
  carb_g numeric not null,
  fat_g numeric not null
);

create index if not exists food_items_name_trgm_idx
  on public.food_items using gin (recipe_name gin_trgm_ops);

alter table public.food_items enable row level security;
drop policy if exists "Authenticated users can read food items" on public.food_items;
create policy "Authenticated users can read food items"
  on public.food_items for select to authenticated using (true);

revoke all on table public.food_items from anon;
grant select on table public.food_items to authenticated;
