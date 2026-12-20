-- Rename food_name -> recipe_name and add closest-match RPC for meal names.
-- Safe to run on databases that already have food_items with food_name.

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'food_items' and column_name = 'food_name'
  ) then
    alter table public.food_items rename column food_name to recipe_name;
  end if;
end $$;

drop index if exists public.food_items_name_trgm_idx;
create index if not exists food_items_recipe_trgm_idx
  on public.food_items using gin (recipe_name gin_trgm_ops);

-- Returns the single closest recipe_name by trigram similarity, with score.
-- Caller decides whether the score is good enough to auto-apply.
create or replace function public.match_recipe(query text)
returns table (
  recipe_name text,
  energy_kcal numeric,
  protein_g numeric,
  carb_g numeric,
  fat_g numeric,
  bowl_g numeric,
  score real
)
language sql
stable
as $$
  select f.recipe_name, f.energy_kcal, f.protein_g, f.carb_g, f.fat_g, f.bowl_g,
         similarity(f.recipe_name, query) as score
  from public.food_items f
  order by similarity(f.recipe_name, query) desc
  limit 1;
$$;

revoke all on function public.match_recipe(text) from anon;
grant execute on function public.match_recipe(text) to authenticated;
