import { useState } from "react";
import { BellRing, Clock3 } from "lucide-react";
import {
  MEAL_REMINDER_META,
  applyReminderSettings,
  loadReminderSettings,
  remindersSupported,
  saveReminderSettings,
  type MealReminderKey,
  type MealReminderSettings,
} from "../../lib/notifications";

export function MealRemindersCard() {
  const [settings, setSettings] = useState<MealReminderSettings>(loadReminderSettings);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const supported = remindersSupported();

  async function persist(next: MealReminderSettings) {
    setBusy(true);
    setNotice("");
    try {
      const applied = await applyReminderSettings(next);
      if (applied) {
        saveReminderSettings(next);
        setSettings(next);
        setNotice(next.enabled ? "Reminders scheduled — you'll get a nudge at each meal time." : "Reminders turned off.");
      } else {
        setNotice("Notification permission was denied. Enable it in Android Settings → Apps → Form & Fuel → Notifications.");
      }
    } catch {
      setNotice("Could not update reminders. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function updateMeal(key: MealReminderKey, patch: Partial<MealReminderSettings["meals"][MealReminderKey]>) {
    const next = { ...settings, meals: { ...settings.meals, [key]: { ...settings.meals[key], ...patch } } };
    void persist(next);
  }

  return <section className="card reminder-card">
    <div className="section-heading">
      <div><div className="section-kicker">MEAL REMINDERS</div><h2>Never miss a log</h2></div>
      <button
        type="button"
        className={`reminder-toggle ${settings.enabled ? "is-on" : ""}`}
        role="switch"
        aria-checked={settings.enabled}
        disabled={busy || !supported}
        onClick={() => void persist({ ...settings, enabled: !settings.enabled })}
      >
        <span className="reminder-toggle-track"><span className="reminder-toggle-thumb" /></span>
        <span>{settings.enabled ? "On" : "Off"}</span>
      </button>
    </div>
    <p>Get a phone notification at each meal time so you never forget to log breakfast, lunch, snacks, or dinner.</p>
    {!supported && <div className="portal-muted">Meal reminders are available in the Android app.</div>}
    <div className="reminder-meal-list">
      {(Object.keys(MEAL_REMINDER_META) as MealReminderKey[]).map((key) => {
        const meal = settings.meals[key];
        return <div className={`reminder-meal-row ${meal.enabled && settings.enabled ? "is-active" : ""}`} key={key}>
          <label className="reminder-meal-check">
            <input
              type="checkbox"
              checked={meal.enabled}
              disabled={busy || !supported}
              onChange={(event) => updateMeal(key, { enabled: event.target.checked })}
            />
            <span>{MEAL_REMINDER_META[key].label}</span>
          </label>
          <label className="reminder-time">
            <Clock3 size={13} />
            <input
              type="time"
              value={meal.time}
              disabled={busy || !supported || !meal.enabled}
              onChange={(event) => updateMeal(key, { time: event.target.value })}
            />
          </label>
        </div>;
      })}
    </div>
    {notice && <div className="reminder-notice"><BellRing size={14} /> {notice}</div>}
  </section>;
}
