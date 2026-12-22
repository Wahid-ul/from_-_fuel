import { useState } from "react";
import type { FormEvent } from "react";
import { Clock3, Flame, Heart } from "lucide-react";
import { activityOptions } from "../../lib/constants";
import { Modal } from "../../components/Modal";
import type { ActivityLog, ActivityType } from "../../types";

export function ActivityModal({ initialType = "walking", onClose, onSave }: {
  initialType?: ActivityType;
  onClose: () => void;
  onSave: (activity: Omit<ActivityLog, "id" | "time" | "expiresAt">) => Promise<void>;
}) {
  const [activityType, setActivityType] = useState<ActivityType>(initialType);
  const [duration, setDuration] = useState("30");
  const [weight, setWeight] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const minutes = Number(duration);
  const weightKg = weight.trim() ? Number(weight) : 70;
  const activity = activityOptions.find((option) => option.value === activityType) ?? activityOptions[0];
  const estimate = Number.isFinite(minutes) && Number.isFinite(weightKg) && minutes > 0 && weightKg > 0
    ? Math.round(activity.met * weightKg * minutes / 60)
    : 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      setError("Enter a duration between 1 and 1,440 minutes.");
      return;
    }
    if (weight.trim() && (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 300)) {
      setError("Weight must be between 20 and 300 kg.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({ activityType, durationMinutes: minutes, caloriesBurned: estimate });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this activity.");
    } finally {
      setSaving(false);
    }
  }

  return <Modal title="Log everyday activity" onClose={onClose}>
    <p className="modal-intro">Track everyday movement and get a rough estimate of energy used.</p>
    <form onSubmit={submit}>
      <label className="form-label">Activity
        <select value={activityType} onChange={(event) => setActivityType(event.target.value as ActivityType)}>
          {activityOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label className="form-label">Duration <span className="input-unit">minutes</span>
        <input type="number" min="1" max="1440" step="1" required value={duration} onChange={(event) => setDuration(event.target.value)} />
      </label>
      <label className="form-label">Weight <span className="input-unit">kg · optional</span>
        <input type="number" min="20" max="300" step="0.1" placeholder="Leave blank for a general estimate" value={weight} onChange={(event) => setWeight(event.target.value)} />
      </label>
      <div className="activity-estimate"><Flame size={17} /><span><strong>About {estimate} kcal used</strong><small>{weight.trim() ? "Personalized with the weight you entered." : "General estimate using a 70 kg reference."}</small></span></div>
      <div className="retention-hint"><Clock3 size={14} /> Activity logs are automatically deleted after 3 days. Weight is used only for this estimate and is not saved.</div>
      <div className="training-footnote"><Heart size={15} /> Estimates are approximate. Keep activity calories separate from your food goal—you don't need to earn or burn meals.</div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-outline" onClick={onClose} disabled={saving}>Cancel</button><button type="submit" className="button button-dark" disabled={saving}>{saving ? "Saving..." : "Save activity"}</button></div>
    </form>
  </Modal>;
}
