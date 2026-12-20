-- IFCT 2017 food ingredients table (proximate composition, per 100 g).
-- Powers food-item suggestions in meal logging. Run supabase/seed/food_ingredients.sql after this.

create extension if not exists pg_trgm;

create table if not exists public.food_ingredients (
  item_code text primary key,
  item_name text not null,
  water_g numeric,
  protein_g numeric,
  ash_g numeric,
  fat_g numeric,
  fiber_total_g numeric,
  fiber_insoluble_g numeric,
  fiber_soluble_g numeric,
  carb_g numeric,
  energy_kcal numeric,
  bowl_g numeric
);

create index if not exists food_ingredients_name_trgm_idx
  on public.food_ingredients using gin (item_name gin_trgm_ops);

alter table public.food_ingredients enable row level security;
drop policy if exists "Authenticated users can read food ingredients" on public.food_ingredients;
create policy "Authenticated users can read food ingredients"
  on public.food_ingredients for select to authenticated using (true);

revoke all on table public.food_ingredients from anon;
grant select on table public.food_ingredients to authenticated;

-- Closest ingredient match by trigram similarity (for AI-detected food items).
create or replace function public.match_ingredient(query text)
returns table (
  item_code text,
  item_name text,
  water_g numeric,
  protein_g numeric,
  ash_g numeric,
  fat_g numeric,
  fiber_total_g numeric,
  fiber_insoluble_g numeric,
  fiber_soluble_g numeric,
  carb_g numeric,
  energy_kcal numeric,
  bowl_g numeric,
  score real
)
language sql
stable
as $$
  select f.item_code, f.item_name, f.water_g, f.protein_g, f.ash_g, f.fat_g,
         f.fiber_total_g, f.fiber_insoluble_g, f.fiber_soluble_g, f.carb_g,
         f.energy_kcal, f.bowl_g,
         similarity(f.item_name, query) as score
  from public.food_ingredients f
  order by similarity(f.item_name, query) desc
  limit 1;
$$;

revoke all on function public.match_ingredient(text) from anon;
grant execute on function public.match_ingredient(text) to authenticated;
