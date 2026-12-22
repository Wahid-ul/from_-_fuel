import { useState } from "react";
import type { FormEvent } from "react";
import { Clock3, Flame, Plus } from "lucide-react";
import { Modal } from "../../components/Modal";
import type { WorkoutEstimate, WorkoutExercise, WorkoutExerciseDraft } from "../../types";

export function WorkoutModal({ onClose, onEstimate, onSave }: {
  onClose: () => void;
  onEstimate: (exercises: WorkoutExercise[], bodyWeightKg?: number) => Promise<WorkoutEstimate>;
  onSave: (exercises: WorkoutExercise[], estimate: WorkoutEstimate) => Promise<void>;
}) {
  const [exercises, setExercises] = useState<WorkoutExerciseDraft[]>([
    { name: "Goblet squat", sets: "3", reps: "10", weightKg: "", durationMinutes: "6" },
    { name: "Dumbbell chest press", sets: "3", reps: "10", weightKg: "", durationMinutes: "6" },
    { name: "Seated cable row", sets: "3", reps: "10", weightKg: "", durationMinutes: "6" },
    { name: "Romanian deadlift", sets: "3", reps: "10", weightKg: "", durationMinutes: "6" },
  ]);
  const [bodyWeight, setBodyWeight] = useState("");
  const [estimate, setEstimate] = useState<WorkoutEstimate | null>(null);
  const [error, setError] = useState("");
  const [estimating, setEstimating] = useState(false);
  const [saving, setSaving] = useState(false);
  const totalDuration = exercises.reduce((sum, exercise) => sum + (Number(exercise.durationMinutes) || 0), 0);

  function updateExercise(index: number, field: keyof WorkoutExerciseDraft, value: string) {
    setExercises((current) => current.map((exercise, exerciseIndex) =>
      exerciseIndex === index ? { ...exercise, [field]: value } : exercise,
    ));
    setEstimate(null);
    setError("");
  }

  function parseForm(): { parsedExercises: WorkoutExercise[]; bodyWeightKg?: number } | null {
    const parsedExercises = exercises.map((exercise) => ({
      name: exercise.name.trim(),
      sets: Number(exercise.sets),
      reps: Number(exercise.reps),
      weightKg: exercise.weightKg.trim() ? Number(exercise.weightKg) : 0,
      durationMinutes: Number(exercise.durationMinutes),
    }));
    const totalMinutes = parsedExercises.reduce((sum, exercise) => sum + exercise.durationMinutes, 0);
    if (
      parsedExercises.some((exercise) =>
        !exercise.name ||
        exercise.name.length > 80 ||
        !Number.isInteger(exercise.sets) || exercise.sets < 1 || exercise.sets > 20 ||
        !Number.isInteger(exercise.reps) || exercise.reps < 1 || exercise.reps > 100 ||
        !Number.isFinite(exercise.weightKg) || exercise.weightKg < 0 || exercise.weightKg > 500 ||
        !Number.isInteger(exercise.durationMinutes) || exercise.durationMinutes < 1 || exercise.durationMinutes > 180,
      ) ||
      parsedExercises.length < 1 ||
      parsedExercises.length > 12 ||
      totalMinutes > 360
    ) {
      setError("Check each exercise: enter a name, 1–20 sets, 1–100 reps, 0–500 kg, and 1–180 minutes. Total time must be 360 minutes or less.");
      return null;
    }

    const bodyWeightKg = bodyWeight.trim() ? Number(bodyWeight) : undefined;
    if (bodyWeightKg !== undefined && (!Number.isFinite(bodyWeightKg) || bodyWeightKg < 20 || bodyWeightKg > 300)) {
      setError("Your body weight must be between 20 and 300 kg.");
      return null;
    }
    return { parsedExercises, bodyWeightKg };
  }

  async function estimateSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = parseForm();
    if (!parsed) return;
    setEstimating(true);
    setEstimate(null);
    setError("");
    try {
      setEstimate(await onEstimate(parsed.parsedExercises, parsed.bodyWeightKg));
    } catch (estimateError) {
      setError(estimateError instanceof Error ? estimateError.message : "Could not estimate this workout.");
    } finally {
      setEstimating(false);
    }
  }

  async function save() {
    const parsed = parseForm();
    if (!parsed || !estimate) return;
    setSaving(true);
    setError("");
    try {
      await onSave(parsed.parsedExercises, estimate);
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this workout.");
    } finally {
      setSaving(false);
    }
  }

  return <Modal title="Track today's strength workout" className="workout-modal" onClose={onClose}>
    <p className="modal-intro">Record the exercises you did. OpenAI provides a rough calorie estimate from the workout details; it is not a precise measurement.</p>
    <form onSubmit={estimateSubmit}>
      <label className="form-label">Your body weight <span className="input-unit">kg · optional</span>
        <input type="number" min="20" max="300" step="0.1" placeholder="Leave blank for a general estimate" value={bodyWeight} onChange={(event) => { setBodyWeight(event.target.value); setEstimate(null); }} />
      </label>
      <div className="workout-exercise-editor">
        {exercises.map((exercise, index) => <fieldset className="workout-exercise-fieldset" key={index}>
          <div className="workout-exercise-heading">
            <strong>Exercise {String(index + 1).padStart(2, "0")}</strong>
            {exercises.length > 1 && <button className="text-button" type="button" onClick={() => { setExercises((current) => current.filter((_, exerciseIndex) => exerciseIndex !== index)); setEstimate(null); }}>Remove</button>}
          </div>
          <label className="form-label">Type of strength exercise
            <input maxLength={80} required placeholder="e.g. Goblet squat" value={exercise.name} onChange={(event) => updateExercise(index, "name", event.target.value)} />
          </label>
          <div className="workout-exercise-inputs">
            <label className="form-label">Sets<input type="number" min="1" max="20" step="1" required value={exercise.sets} onChange={(event) => updateExercise(index, "sets", event.target.value)} /></label>
            <label className="form-label">Reps / set<input type="number" min="1" max="100" step="1" required value={exercise.reps} onChange={(event) => updateExercise(index, "reps", event.target.value)} /></label>
            <label className="form-label">Lifted weight <span className="input-unit">kg</span><input type="number" min="0" max="500" step="0.5" placeholder="0" value={exercise.weightKg} onChange={(event) => updateExercise(index, "weightKg", event.target.value)} /></label>
            <label className="form-label">Time <span className="input-unit">minutes</span><input type="number" min="1" max="180" step="1" required value={exercise.durationMinutes} onChange={(event) => updateExercise(index, "durationMinutes", event.target.value)} /></label>
          </div>
        </fieldset>)}
      </div>
      <button className="text-button workout-add-exercise" type="button" disabled={exercises.length >= 12} onClick={() => { setExercises((current) => [...current, { name: "", sets: "3", reps: "10", weightKg: "", durationMinutes: "5" }]); setEstimate(null); }}>
        <Plus size={14} /> Add exercise
      </button>
      <div className="workout-duration-summary"><Clock3 size={14} /> Total exercise time: <strong>{totalDuration} min</strong></div>
      <div className="retention-hint"><Clock3 size={14} /> Workout details expire after 3 days. Your body weight is used for this estimate only and is not saved.</div>
      {estimate && <div className="activity-estimate workout-result"><Flame size={18} /><span><strong>About {estimate.caloriesBurned} kcal estimated</strong><small>{estimate.note || "Strength calorie estimates can vary and should be treated as approximate."}</small></span></div>}
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions workout-modal-actions">
        <button type="button" className="button button-outline" onClick={onClose} disabled={estimating || saving}>Cancel</button>
        <button type="submit" className="button button-outline" disabled={estimating || saving}>{estimating ? "Estimating..." : estimate ? "Recalculate" : "Estimate calories"}</button>
        <button type="button" className="button button-dark" onClick={() => void save()} disabled={!estimate || estimating || saving}>{saving ? "Saving..." : "Save workout"}</button>
      </div>
    </form>
  </Modal>;
}
