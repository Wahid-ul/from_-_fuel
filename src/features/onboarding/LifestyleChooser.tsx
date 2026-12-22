import { useState } from "react";
import type { FormEvent } from "react";
import { Activity as ActivityIcon, ArrowRight, Check, Dumbbell, Footprints } from "lucide-react";
import type { ExperienceMode } from "../../types";

export function LifestyleChooser({ userName, onContinue }: {
  userName: string;
  onContinue: (mode: ExperienceMode) => Promise<boolean>;
}) {
  const [selectedMode, setSelectedMode] = useState<ExperienceMode | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selectedMode) {
      setError("Choose Training mode or Everyday mode to continue.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const saved = await onContinue(selectedMode);
      if (!saved) setError("Could not save this choice. Please try again.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this choice.");
    } finally {
      setSaving(false);
    }
  }

  return <main className="lifestyle-screen">
    <a className="brand lifestyle-brand" href="#" onClick={(event) => event.preventDefault()}>
      <span className="brand-mark"><ActivityIcon size={21} strokeWidth={2.8} /></span>
      <span>form<span className="brand-light">&fuel</span></span>
    </a>
    <section className="lifestyle-card">
      <div className="auth-icon"><Footprints size={21} /></div>
      <div className="section-kicker">MAKE IT YOURS</div>
      <h1>Choose your lifestyle{userName ? `, ${userName}` : ""}.</h1>
      <p className="lifestyle-intro">Pick the experience that fits you. We’ll tailor your first guided tour to what you choose.</p>
      <form onSubmit={submit}>
        <div className="lifestyle-options" role="group" aria-label="Choose your lifestyle">
          <button
            type="button"
            className={`lifestyle-option${selectedMode === "training" ? " selected" : ""}`}
            aria-pressed={selectedMode === "training"}
            onClick={() => setSelectedMode("training")}
          >
            <span className="lifestyle-option-icon"><Dumbbell size={19} /></span>
            <span className="lifestyle-option-copy"><strong>Training mode</strong><small>Strength workouts, gym-day plans, and rest-day recovery.</small></span>
            {selectedMode === "training" && <Check size={17} />}
          </button>
          <button
            type="button"
            className={`lifestyle-option${selectedMode === "everyday" ? " selected" : ""}`}
            aria-pressed={selectedMode === "everyday"}
            onClick={() => setSelectedMode("everyday")}
          >
            <span className="lifestyle-option-icon"><Footprints size={19} /></span>
            <span className="lifestyle-option-copy"><strong>Everyday mode</strong><small>Walking, cycling, chores, and movement without a gym plan.</small></span>
            {selectedMode === "everyday" && <Check size={17} />}
          </button>
        </div>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="button button-dark lifestyle-continue" type="submit" disabled={saving || !selectedMode}>
F          {saving ? "Saving your choice..." : "Continue to your guide"} <ArrowRight size={16} />
        </button>
      </form>
      <p className="lifestyle-note">You can switch modes anytime from the Form & Fuel menu.</p>
    </section>
  </main>;
}
