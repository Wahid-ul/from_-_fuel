import { useState, useEffect, useRef } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Camera, Clock3, Plus, Search, Upload } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { Camera as CapacitorCamera, CameraResultType, CameraSource } from "@capacitor/camera";
import { newMealItemDraft, mealItemGrams, mealItemMacros, searchFoodItems, matchRecipeName, mealItemDraftsFromAnalysis, FoodSearchInput, MealItemRow } from "./meal-items";
import { Modal } from "../../components/Modal";
import type { AnalyzedMealPhoto, FoodItem, Meal, MealItemDraft, MealItemRecord, Plan } from "../../types";

export function MealModal({
  plan,
  onClose,
  onSave,
  onAnalyzePhoto,
  onDiscardPhoto,
}: {
  plan: Plan;
  onClose: () => void;
  onSave: (meal: Omit<Meal, "id" | "time" | "expiresAt"> & { name: string }) => Promise<void>;
  onAnalyzePhoto: (file: File) => Promise<AnalyzedMealPhoto>;
  onDiscardPhoto: (photoPath: string) => Promise<void>;
}) {
  const [form, setForm] = useState({ name: "" });
  const [items, setItems] = useState<MealItemDraft[]>(() => [newMealItemDraft()]);
  const [totals, setTotals] = useState({ calories: "", protein: "", carbs: "", fat: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [photoPreview, setPhotoPreview] = useState("");
  const photoInput = useRef<HTMLInputElement>(null);
  const pendingPhotoPath = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  const itemsSignature = items.map((item) => [
    item.food?.food_code ?? "",
    item.custom ? "custom" : "db",
    item.amount,
    item.unit,
    item.macros.calories,
    item.macros.protein,
    item.macros.carbs,
    item.macros.fat,
  ].join(":")).join("|");

  useEffect(() => {
    const sum = { calories: 0, protein: 0, carbs: 0, fat: 0 };
    for (const item of items) {
      const macros = mealItemMacros(item);
      sum.calories += macros.calories;
      sum.protein += macros.protein;
      sum.carbs += macros.carbs;
      sum.fat += macros.fat;
    }
    setTotals({
      calories: String(Math.round(sum.calories)),
      protein: String(Math.round(sum.protein * 10) / 10),
      carbs: String(Math.round(sum.carbs * 10) / 10),
      fat: String(Math.round(sum.fat * 10) / 10),
    });
    // itemsSignature captures every field that changes the computed totals.
  }, [itemsSignature]);

  function updateItem(id: string, patch: Partial<MealItemDraft>) {
    setItems((previous) => previous.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  function pickFoodForItem(id: string, food: FoodItem) {
    setItems((previous) => previous.map((item) => item.id === id
      ? { ...item, name: food.recipe_name, food, custom: false }
      : item));
  }

  async function fillItemsFromMealName(mealName: string) {
    if (plan === "free") {
      setNotice("Food suggestions require a Pro or Max plan.");
      return;
    }
    const tokens = mealName.toLowerCase().split(/[^a-zA-Z]+/).filter((token) => token.length >= 3).slice(0, 4);
    if (!tokens.length) {
      setNotice("Enter a meal name to find matching foods.");
      return;
    }
    const found: FoodItem[] = [];
    const seen = new Set<string>();
    for (const token of tokens) {
      const matches = await searchFoodItems(token, 3, "ingredient");
      for (const match of matches) {
        if (seen.has(match.food_code)) continue;
        seen.add(match.food_code);
        found.push(match);
        if (found.length >= 5) break;
      }
      if (found.length >= 5) break;
    }
    if (!found.length) {
      setNotice(`No ingredient matches found for "${mealName}". Add foods manually.`);
      return;
    }
    setItems(found.map((food) => ({
      id: crypto.randomUUID(),
      name: food.recipe_name,
      food,
      amount: "100",
      unit: "g",
      custom: false,
      macros: { calories: "", protein: "", carbs: "", fat: "" },
    })));
    setNotice(`Filled ${found.length} food item(s) from "${mealName}". Check portions, then save.`);
  }

  function toggleCustomMacros(id: string) {
    setItems((previous) => previous.map((item) => {
      if (item.id !== id) return item;
      if (item.custom) {
        return item.food ? { ...item, custom: false } : item;
      }
      const macros = mealItemMacros(item);
      return {
        ...item,
        custom: true,
        macros: {
          calories: String(Math.round(macros.calories)),
          protein: String(Math.round(macros.protein * 10) / 10),
          carbs: String(Math.round(macros.carbs * 10) / 10),
          fat: String(Math.round(macros.fat * 10) / 10),
        },
      };
    }));
  }

  async function handlePhotoFile(file: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPEG, PNG, or WebP meal photo.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Choose an image smaller than 10 MB.");
      return;
    }

    setAnalyzing(true);
    setError("");
    setNotice("");
    try {
      const analyzed = await onAnalyzePhoto(file);
      const previousPhotoPath = pendingPhotoPath.current;
      pendingPhotoPath.current = analyzed.photoPath;
      if (previousPhotoPath) await onDiscardPhoto(previousPhotoPath);
      setPhotoPreview(URL.createObjectURL(file));
      const recipeMatch = await matchRecipeName(analyzed.name);
      const matchedName = recipeMatch && recipeMatch.score >= 0.3 ? recipeMatch.recipe_name : analyzed.name;
      setForm({ name: matchedName });
      setItems(await mealItemDraftsFromAnalysis(analyzed.items));
      setNotice(recipeMatch && recipeMatch.score >= 0.3
        ? `Matched to recipe "${recipeMatch.recipe_name}". Check each food item and portion, then save.`
        : "AI estimate added. Check each food item and portion, then save.");
    } catch (photoError) {
      setError(photoError instanceof Error ? photoError.message : "Could not analyze this photo.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    input.value = "";
    await handlePhotoFile(file);
  }

  async function takePhoto() {
    if (!Capacitor.isNativePlatform()) return;
    setError("");
    setNotice("");
    try {
      const photo = await CapacitorCamera.getPhoto({
        quality: 90,
        allowEditing: false,
        resultType: CameraResultType.Uri,
        source: CameraSource.Camera,
      });
      if (!photo.webPath) return;
      const blob = await (await fetch(photo.webPath)).blob();
      const file = new File([blob], `meal-${Date.now()}.jpg`, { type: blob.type || "image/jpeg" });
      await handlePhotoFile(file);
    } catch {
      setError("Could not capture the photo. Please try again or upload one instead.");
    }
  }

  function close() {
    if (analyzing || saving) return;
    const photoPath = pendingPhotoPath.current;
    pendingPhotoPath.current = null;
    if (photoPath) void onDiscardPhoto(photoPath);
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const namedItems = items.filter((item) => item.name.trim());
    const totalValues = [totals.calories, totals.protein, totals.carbs, totals.fat].map(Number);
    if (!form.name.trim() || !namedItems.length) {
      setError("Enter a meal name and at least one food item."); return;
    }
    for (const item of namedItems) {
      if (!item.custom && item.food) {
        const amount = Number(item.amount);
        if (!Number.isFinite(amount) || amount <= 0) {
          setError(`Enter a portion size for ${item.food.recipe_name}.`); return;
        }
      } else {
        for (const value of Object.values(item.macros)) {
          if (value.trim() !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
            setError(`Macro values for ${item.name.trim()} must be non-negative numbers.`); return;
          }
        }
      }
    }
    if (totalValues.some((value) => !Number.isFinite(value) || value < 0)) {
      setError("Meal totals must be non-negative numbers."); return;
    }
    const records: MealItemRecord[] = namedItems.map((item) => {
      const macros = mealItemMacros(item);
      return {
        name: item.food && !item.custom ? item.food.recipe_name : item.name.trim(),
        grams: Math.round(mealItemGrams(item) * 10) / 10,
        calories: Math.round(macros.calories * 10) / 10,
        protein: Math.round(macros.protein * 10) / 10,
        carbs: Math.round(macros.carbs * 10) / 10,
        fat: Math.round(macros.fat * 10) / 10,
      };
    });
    setSaving(true); setError("");
    try {
      await onSave({
        name: form.name.trim(),
        calories: totalValues[0],
        protein: totalValues[1],
        carbs: totalValues[2],
        fat: totalValues[3],
        items: records,
        photoPath: pendingPhotoPath.current ?? undefined,
        isEstimate: Boolean(pendingPhotoPath.current),
      });
      pendingPhotoPath.current = null;
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save your meal.");
    } finally { setSaving(false); }
  }
  return <Modal title="Log a meal" onClose={close} className="meal-modal">
    <p className="modal-intro">Name your meal, add each food with its portion, or upload a photo for an AI estimate.</p>
    <form onSubmit={submit}>
      {plan === "free" ? <div className="meal-photo-locked">
        <span className="photo-prompt-icon"><Camera size={17} /></span>
        <span><strong>Photo estimates are a Pro feature</strong><small>Upgrade to Pro or Max in Profile &amp; progress to analyze meal photos.</small></span>
      </div> : <div className="meal-photo-tool">
        <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" className="visually-hidden" onChange={selectPhoto} />
        {photoPreview && <img className="meal-photo-preview" src={photoPreview} alt="Selected meal for nutrition estimate" />}
        <div className="meal-photo-copy">
          <span className="photo-prompt-icon"><Camera size={17} /></span>
          <span><strong>Estimate from a photo</strong><small>AI lists the foods and portions for you to review.</small></span>
        </div>
        <button type="button" className="button button-outline meal-photo-button" onClick={() => photoInput.current?.click()} disabled={analyzing || saving}>
          <Upload size={15} /> {analyzing ? "Analyzing..." : photoPreview ? "Choose another photo" : "Upload photo"}
        </button>
        {Capacitor.isNativePlatform() && <button type="button" className="button button-outline meal-photo-button" onClick={() => void takePhoto()} disabled={analyzing || saving}>
          <Camera size={15} /> Take photo
        </button>}
      </div>}
      {notice && <div className="auth-notice" role="status">{notice}</div>}
      <label className="form-label">Meal name
        <FoodSearchInput
          heading="Recipe suggestions"
          locked={plan === "free"}
          placeholder="e.g. Sunday lunch"
          value={form.name}
          onChange={(name) => setForm({ name })}
          onSelect={(food) => {
            setForm({ name: food.recipe_name });
            void fillItemsFromMealName(food.recipe_name);
          }}
        />
        {plan !== "free" && form.name.trim() && <button type="button" className="text-button meal-fill-button" onClick={() => void fillItemsFromMealName(form.name)}><Search size={13} /> Find matching foods</button>}
      </label>
      <div className="meal-items">
        <div className="meal-items-heading"><span className="section-kicker">FOOD ITEMS</span><button type="button" className="text-button" onClick={() => setItems((previous) => [...previous, newMealItemDraft()])}><Plus size={14} /> Add food</button></div>
        {items.map((item, index) => <MealItemRow
          key={item.id}
          index={index}
          item={item}
          onChange={(patch) => updateItem(item.id, patch)}
          onPickFood={(food) => pickFoodForItem(item.id, food)}
          onToggleCustom={() => toggleCustomMacros(item.id)}
          locked={plan === "free"}
          onRemove={() => setItems((previous) => previous.length > 1 ? previous.filter((entry) => entry.id !== item.id) : previous)}
        />)}
      </div>
      <div className="meal-totals">
        <div className="section-kicker">MEAL TOTAL · EDITABLE</div>
        <label className="form-label">Calories <span className="input-unit">kcal</span><input type="number" min="0" step="any" placeholder="0" value={totals.calories} onChange={(event) => setTotals({ ...totals, calories: event.target.value })} /></label>
        <div className="form-macro-grid">
          {(["protein", "carbs", "fat"] as const).map((field) => <label className="form-label" key={field}>{field[0].toUpperCase() + field.slice(1)} <span className="input-unit">g</span><input type="number" min="0" step="any" placeholder="0" value={totals[field]} onChange={(event) => setTotals({ ...totals, [field]: event.target.value })} /></label>)}
        </div>
      </div>
      <div className="retention-hint"><Clock3 size={14} /> Meal logs and photos are automatically deleted after 3 days. Indian food database values are per 100 g; bowl portions use each food's bowl weight when known.</div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-outline" onClick={close} disabled={analyzing || saving}>Cancel</button><button type="submit" className="button button-dark" disabled={saving || analyzing}>{saving ? "Saving..." : "Save meal"}</button></div>
    </form>
  </Modal>;
}
