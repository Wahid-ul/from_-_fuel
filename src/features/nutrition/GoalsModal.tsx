import { useState } from "react";
import type { FormEvent } from "react";
import { Sparkles } from "lucide-react";
import { Modal } from "../../components/Modal";
import type { Goals } from "../../types";

export function GoalsModal({ goals, onClose, onSave }: { goals: Goals; onClose: () => void; onSave: (goals: Goals) => Promise<void> }) {
  const [form, setForm] = useState(goals);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (Object.values(form).some((value) => !Number.isFinite(value) || value <= 0)) return;
    setSaving(true); setError("");
    void onSave(form).catch((saveError: unknown) => setError(saveError instanceof Error ? saveError.message : "Could not save your goals."))
      .finally(() => setSaving(false));
  }
  return <Modal title="Your daily goals" onClose={onClose}><p className="modal-intro">Set your personal nutrition targets. You can update these anytime.</p><form onSubmit={submit}>
    {(["calories", "protein", "carbs", "fat"] as const).map((field) => <label className="form-label" key={field}>{field === "fat" ? "Healthy fats" : field[0].toUpperCase() + field.slice(1)} <span className="input-unit">{field === "calories" ? "kcal" : "g"}</span><input type="number" min="1" required value={form[field]} onChange={(event) => setForm({ ...form, [field]: Number(event.target.value) })} /></label>)}
    <div className="retention-hint"><Sparkles size={14} /> Targets are starting points, not medical advice.</div>
    {error && <div className="form-error">{error}</div>}
    <div className="modal-actions"><button type="button" className="button button-outline" onClick={onClose}>Cancel</button><button type="submit" className="button button-dark" disabled={saving}>{saving ? "Saving..." : "Save goals"}</button></div>
  </form></Modal>;
}
