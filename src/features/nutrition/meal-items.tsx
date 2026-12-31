import { useState, useEffect, useRef } from "react";
import { Lock, X } from "lucide-react";
import { supabase } from "../../lib/supabase";
import type { AnalyzedMealItem, FoodItem, FoodSource, MealItemDraft } from "../../types";

export const BOWL_FALLBACK_GRAMS = 150;

export function newMealItemDraft(): MealItemDraft {
  return {
    id: crypto.randomUUID(),
    name: "",
    food: null,
    amount: "100",
    unit: "g",
    custom: true,
    macros: { calories: "", protein: "", carbs: "", fat: "" },
  };
}

export function mealItemGrams(item: MealItemDraft): number {
  const amount = Number(item.amount);
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const bowlGrams = item.food?.bowl_g ?? BOWL_FALLBACK_GRAMS;
  return item.unit === "bowl" ? amount * bowlGrams : amount;
}

export function mealItemMacros(item: MealItemDraft): { calories: number; protein: number; carbs: number; fat: number } {
  if (item.custom || !item.food) {
    return {
      calories: Number(item.macros.calories) || 0,
      protein: Number(item.macros.protein) || 0,
      carbs: Number(item.macros.carbs) || 0,
      fat: Number(item.macros.fat) || 0,
    };
  }
  const scale = mealItemGrams(item) / 100;
  return {
    calories: Number(item.food.energy_kcal) * scale,
    protein: Number(item.food.protein_g) * scale,
    carbs: Number(item.food.carb_g) * scale,
    fat: Number(item.food.fat_g) * scale,
  };
}

export const FOOD_ITEM_COLUMNS = "food_code,recipe_name,energy_kcal,protein_g,carb_g,fat_g,bowl_g";

export const INGREDIENT_COLUMNS = "item_code,item_name,energy_kcal,protein_g,carb_g,fat_g,bowl_g";

export function escapeFoodPattern(query: string): string {
  return query.trim().replace(/[%_\\]/g, "");
}

export function normalizeIngredient(row: Record<string, unknown>): FoodItem {
  return {
    food_code: String(row.item_code ?? ""),
    recipe_name: String(row.item_name ?? ""),
    energy_kcal: Number(row.energy_kcal) || 0,
    protein_g: Number(row.protein_g) || 0,
    carb_g: Number(row.carb_g) || 0,
    fat_g: Number(row.fat_g) || 0,
    bowl_g: row.bowl_g == null ? null : Number(row.bowl_g),
  };
}

export async function searchFoodItems(query: string, limit = 6, source: FoodSource = "recipe"): Promise<FoodItem[]> {
  if (!supabase) return [];
  const pattern = escapeFoodPattern(query);
  if (pattern.length < 2) return [];
  const nameColumn = source === "recipe" ? "recipe_name" : "item_name";
  const { data, error } = await supabase.from(source === "recipe" ? "food_items" : "food_ingredients")
    .select(source === "recipe" ? FOOD_ITEM_COLUMNS : INGREDIENT_COLUMNS)
    .ilike(nameColumn, `%${pattern}%`)
    .order(nameColumn)
    .limit(limit);
  if (error) {
    console.error(`Food search failed (${source}):`, error.message);
    return [];
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return source === "recipe" ? rows as unknown as FoodItem[] : rows.map(normalizeIngredient);
}

export async function matchFoodItem(query: string): Promise<FoodItem | null> {
  if (!supabase || !query.trim()) return null;
  const { data, error } = await supabase.rpc("match_ingredient", { query: query.trim().slice(0, 200) });
  if (error) console.error("Ingredient match failed:", error.message);
  if (error || !Array.isArray(data) || !data.length) return null;
  return normalizeIngredient(data[0] as Record<string, unknown>);
}

export async function matchRecipeName(query: string): Promise<{ recipe_name: string; score: number } | null> {
  if (!supabase || !query.trim()) return null;
  const { data, error } = await supabase.rpc("match_recipe", { query: query.trim().slice(0, 200) });
  if (error) console.error("Recipe match failed:", error.message);
  if (error || !Array.isArray(data) || !data.length) return null;
  const row = data[0] as { recipe_name: string; score: number };
  return { recipe_name: row.recipe_name, score: Number(row.score) };
}

export async function mealItemDraftsFromAnalysis(aiItems: AnalyzedMealItem[]): Promise<MealItemDraft[]> {
  const drafts: MealItemDraft[] = [];
  for (const aiItem of aiItems.slice(0, 12)) {
    const grams = Math.round(Number(aiItem.grams));
    const portion = String(Number.isFinite(grams) && grams > 0 ? grams : 100);
    const food = await matchFoodItem(aiItem.name);
    if (food) {
      drafts.push({
        id: crypto.randomUUID(),
        name: food.recipe_name,
        food,
        amount: portion,
        unit: "g",
        custom: false,
        macros: { calories: "", protein: "", carbs: "", fat: "" },
      });
    } else {
      drafts.push({
        id: crypto.randomUUID(),
        name: aiItem.name,
        food: null,
        amount: portion,
        unit: "g",
        custom: true,
        macros: {
          calories: String(Math.round(Number(aiItem.calories) || 0)),
          protein: String(Math.round(Number(aiItem.protein) * 10) / 10 || 0),
          carbs: String(Math.round(Number(aiItem.carbs) * 10) / 10 || 0),
          fat: String(Math.round(Number(aiItem.fat) * 10) / 10 || 0),
        },
      });
    }
  }
  return drafts.length ? drafts : [newMealItemDraft()];
}

export function FoodSearchInput({ value, onChange, onSelect, placeholder, heading, source = "recipe", locked = false }: {
  value: string;
  onChange: (value: string) => void;
  onSelect: (food: FoodItem) => void;
  placeholder?: string;
  heading?: string;
  source?: FoodSource;
  locked?: boolean;
}) {
  const [matches, setMatches] = useState<FoodItem[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const query = value.trim();
    if (!supabase || locked || query.length < 2) {
      if (query.length >= 2) console.log(`[food-search] "${query}" skipped: supabase=${Boolean(supabase)} locked=${locked}`);
      setMatches([]);
      return;
    }
    timer.current = setTimeout(() => {
      void searchFoodItems(query, 6, source).then((items) => {
        console.log(`[food-search] "${query}" (${source}) -> ${items.length} match(es)`);
        setMatches(items);
      });
    }, 250);
  }, [value, source, locked]);

  return <span className="food-name-field">
    <input
      placeholder={placeholder}
      value={value}
      onChange={(event) => { onChange(event.target.value); setOpen(true); }}
      onFocus={() => setOpen(true)}
      onBlur={() => window.setTimeout(() => setOpen(false), 150)}
      onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
    />
    {locked && <span className="food-search-lock" title="Food suggestions require a Pro or Max plan"><Lock size={11} /> Pro</span>}
    {open && matches.length > 0 && <span className="food-suggest" role="listbox" aria-label="Food database suggestions">
      <span className="food-suggest-head">{heading ?? "Indian food database · per 100 g"}</span>
      {matches.map((food) => <button
        type="button"
        role="option"
        aria-selected="false"
        className="food-suggest-item"
        key={food.food_code}
        onMouseDown={(event) => { event.preventDefault(); onSelect(food); setOpen(false); }}
      >
        <strong>{food.recipe_name}</strong>
        <span>{Math.round(Number(food.energy_kcal))} kcal · P {Math.round(Number(food.protein_g) * 10) / 10}g · C {Math.round(Number(food.carb_g) * 10) / 10}g · F {Math.round(Number(food.fat_g) * 10) / 10}g{food.bowl_g ? ` · bowl ≈${Math.round(Number(food.bowl_g))} g` : ""}</span>
      </button>)}
    </span>}
  </span>;
}

export function MealItemRow({ index, item, onChange, onPickFood, onToggleCustom, onRemove, locked }: {
  index: number;
  item: MealItemDraft;
  onChange: (patch: Partial<MealItemDraft>) => void;
  onPickFood: (food: FoodItem) => void;
  onToggleCustom: () => void;
  onRemove: () => void;
  locked?: boolean;
}) {
  const macros = mealItemMacros(item);
  const grams = mealItemGrams(item);
  const usesDatabase = !item.custom && Boolean(item.food);
  return <div className="meal-item">
    <div className="meal-item-top">
      <span className="meal-item-number">{index + 1}</span>
      <FoodSearchInput
        source="ingredient"
        heading="IFCT ingredients · per 100 g"
        locked={locked}
        value={item.name}
        placeholder="Food item name (e.g. Dal, Roti, Paneer)"
        onChange={(name) => onChange({ name })}
        onSelect={onPickFood}
      />
      <button type="button" className="meal-item-remove" aria-label={`Remove food item ${index + 1}`} onClick={onRemove}><X size={14} /></button>
    </div>
    <div className="meal-item-controls">
      <label className="meal-item-portion">Portion
        <span className="meal-item-portion-fields">
          <input type="number" min="0" step="any" value={item.amount} onChange={(event) => onChange({ amount: event.target.value })} aria-label="Portion size" />
          <select value={item.unit} onChange={(event) => onChange({ unit: event.target.value === "bowl" ? "bowl" : "g" })} aria-label="Portion unit">
            <option value="g">g</option>
            <option value="bowl">bowl{item.food?.bowl_g ? ` (≈${Math.round(Number(item.food.bowl_g))} g)` : ` (≈${BOWL_FALLBACK_GRAMS} g)`}</option>
          </select>
        </span>
      </label>
      <button
        type="button"
        className="meal-item-custom-toggle"
        disabled={item.custom && !item.food}
        title={item.custom && !item.food ? "Pick a food above to auto-calculate, or enter macros manually" : undefined}
        onClick={onToggleCustom}
      >{usesDatabase ? "Edit macros" : "Use food values"}</button>
    </div>
    {usesDatabase && <div className="meal-item-macros">
      ≈ {Math.round(macros.calories)} kcal · P {Math.round(macros.protein * 10) / 10}g · C {Math.round(macros.carbs * 10) / 10}g · F {Math.round(macros.fat * 10) / 10}g
      <small> for {Math.round(grams).toLocaleString()} g{item.unit === "bowl" ? ` (${item.amount} bowl${Number(item.amount) === 1 ? "" : "s"})` : ""}</small>
    </div>}
    {(item.custom || !item.food) && <div className="meal-item-custom-macros">
      {([
        ["calories", "kcal"],
        ["protein", "g"],
        ["carbs", "g"],
        ["fat", "g"],
      ] as const).map(([field, unit]) => <label className="form-label" key={field}>{field === "calories" ? "kcal" : field[0].toUpperCase() + field.slice(1)} <span className="input-unit">{unit}</span>
        <input type="number" min="0" step="any" placeholder="0" value={item.macros[field]} onChange={(event) => onChange({ macros: { ...item.macros, [field]: event.target.value } })} />
      </label>)}
      <small className="meal-item-custom-note">Manual totals for this portion{item.unit === "bowl" ? ` (≈${Math.round(grams).toLocaleString()} g)` : ` (${Math.round(grams).toLocaleString()} g)`}.</small>
    </div>}
  </div>;
}
