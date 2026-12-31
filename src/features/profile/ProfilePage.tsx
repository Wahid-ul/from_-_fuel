import { useState, useEffect } from "react";
import type { FormEvent } from "react";
import { Capacitor } from "@capacitor/core";
import { ArrowRight, Clock3, LogOut, ShieldCheck } from "lucide-react";
import { dateKey, formatProgressDay } from "../../lib/utils";
import type { DietitianApplication, DietitianOption, ExperienceMode, Goals, HealthProfile, Plan, PortalRole, ProgressDay } from "../../types";
import { MealRemindersCard } from "../notifications/MealRemindersCard";

export function ProfilePage({ email, profile, progressDays, progressLoading, progressError, experienceMode, goals, dietitianApplication, dietitianDirectory, sharedDietitianId, portalRoles, portalLoading, portalError, onRequestDietitianAccess, onShareWithDietitian, onRevokeDietitianSharing, onSaveProfile, onSaveWeight, onChangeMode, onSignOut, plan, planBusy, onUpgrade }: {
  email: string;
  profile: HealthProfile;
  progressDays: ProgressDay[];
  progressLoading: boolean;
  progressError: string;
  experienceMode: ExperienceMode;
  goals: Goals;
  dietitianApplication: DietitianApplication | null;
  dietitianDirectory: DietitianOption[];
  sharedDietitianId: string | null;
  portalRoles: PortalRole[];
  portalLoading: boolean;
  portalError: string;
  onRequestDietitianAccess: (fullName: string, credential: string) => Promise<boolean>;
  onShareWithDietitian: (dietitianId: string) => Promise<boolean>;
  onRevokeDietitianSharing: () => Promise<boolean>;
  onSaveProfile: (profile: HealthProfile) => Promise<boolean>;
  onSaveWeight: (weight: number) => Promise<boolean>;
  onChangeMode: (mode: ExperienceMode) => Promise<boolean>;
  onSignOut: () => void;
  plan: Plan;
  planBusy: Plan | null;
  onUpgrade: (plan: Exclude<Plan, "free">) => Promise<void> | void;
}) {
  const [form, setForm] = useState(profile);
  const [weightInput, setWeightInput] = useState(profile.weightKg?.toString() ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingWeight, setSavingWeight] = useState(false);
  const [savingMode, setSavingMode] = useState(false);
  const [applicationName, setApplicationName] = useState(profile.fullName);
  const [applicationCredential, setApplicationCredential] = useState("");
  const [applicationBusy, setApplicationBusy] = useState(false);
  const [selectedDietitian, setSelectedDietitian] = useState(sharedDietitianId ?? "");
  const [sharingBusy, setSharingBusy] = useState(false);
  const [sharingError, setSharingError] = useState("");

  useEffect(() => {
    setForm(profile);
    setWeightInput(profile.weightKg?.toString() ?? "");
    setApplicationName(profile.fullName);
  }, [profile]);
  useEffect(() => setSelectedDietitian(sharedDietitianId ?? ""), [sharedDietitianId]);

  async function submitProfile(event: FormEvent) {
    event.preventDefault();
    setSavingProfile(true);
    try {
      await onSaveProfile(form);
    } finally {
      setSavingProfile(false);
    }
  }

  async function submitWeight(event: FormEvent) {
    event.preventDefault();
    const weight = Number(weightInput);
    if (!Number.isFinite(weight) || weight < 20 || weight > 300) return;
    setSavingWeight(true);
    try {
      await onSaveWeight(weight);
    } finally {
      setSavingWeight(false);
    }
  }

  async function selectMode(mode: ExperienceMode) {
    setSavingMode(true);
    try {
      await onChangeMode(mode);
    } finally {
      setSavingMode(false);
    }
  }

  async function submitDietitianApplication(event: FormEvent) {
    event.preventDefault();
    setApplicationBusy(true);
    try {
      await onRequestDietitianAccess(applicationName, applicationCredential);
    } finally {
      setApplicationBusy(false);
    }
  }

  async function submitDietitianSharing(event: FormEvent) {
    event.preventDefault();
    if (!selectedDietitian) return;
    setSharingBusy(true);
    setSharingError("");
    try {
      if (!await onShareWithDietitian(selectedDietitian)) {
        setSharingError("Sharing could not be updated. Check the message above and try again.");
      }
    } finally {
      setSharingBusy(false);
    }
  }

  async function revokeSharing() {
    setSharingBusy(true);
    setSharingError("");
    try {
      if (!await onRevokeDietitianSharing()) {
        setSharingError("Sharing could not be revoked. Check the message above and try again.");
      }
    } finally {
      setSharingBusy(false);
    }
  }

  return <div className="profile-page">
    <div className="page-heading profile-heading">
      <div>
        <div className="eyebrow">YOUR ACCOUNT</div>
        <h1>Profile & progress</h1>
        <p>Manage your health details and review your recent habits.</p>
      </div>
      <button className="button button-outline" onClick={() => void onSignOut()}><LogOut size={15} /> Sign out</button>
    </div>

    <div className="profile-top-grid">
      <section className="card profile-card">
        <div className="section-heading">
          <div><div className="section-kicker">PERSONAL DETAILS</div><h2>Health profile</h2></div>
          <span className="profile-email">{email}</span>
        </div>
        <form className="profile-form" onSubmit={(event) => void submitProfile(event)}>
          <label className="form-label">Full name
            <input type="text" maxLength={100} value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} placeholder="Your name" />
          </label>
          <label className="form-label">Date of birth
            <input type="date" max={dateKey(new Date())} value={form.dateOfBirth} onChange={(event) => setForm({ ...form, dateOfBirth: event.target.value })} />
          </label>
          <label className="form-label">Height (cm)
            <input type="number" min="50" max="270" step="0.1" value={form.heightCm ?? ""} onChange={(event) => setForm({ ...form, heightCm: event.target.value ? Number(event.target.value) : null })} placeholder="e.g. 170" />
          </label>
          <label className="form-label">Current weight (kg)
            <input type="number" min="20" max="300" step="0.1" value={form.weightKg ?? ""} onChange={(event) => setForm({ ...form, weightKg: event.target.value ? Number(event.target.value) : null })} placeholder="e.g. 68" />
          </label>
          <label className="form-label">Activity level
            <select value={form.activityLevel} onChange={(event) => setForm({ ...form, activityLevel: event.target.value })}>
              <option value="">Select activity level</option>
              <option value="sedentary">Mostly sitting</option>
              <option value="light">Lightly active</option>
              <option value="moderate">Moderately active</option>
              <option value="active">Very active</option>
              <option value="very_active">Highly active</option>
            </select>
          </label>
          <label className="form-label">Fitness goal
            <select value={form.fitnessGoal} onChange={(event) => setForm({ ...form, fitnessGoal: event.target.value })}>
              <option value="">Select a goal</option>
              <option value="maintain">Maintain weight</option>
              <option value="lose_weight">Lose weight</option>
              <option value="gain_weight">Gain weight</option>
              <option value="build_strength">Build strength</option>
              <option value="general_fitness">General fitness</option>
            </select>
          </label>
          <div className="profile-form-actions">
            <button type="submit" className="button button-dark" disabled={savingProfile}>{savingProfile ? "Saving..." : "Save health profile"}</button>
            <small>Your calorie and macro targets stay as you set them.</small>
          </div>
        </form>
        <div className="profile-mode-row">
          <span><strong>Dashboard mode</strong><small>Choose the experience that fits you.</small></span>
          <select aria-label="Dashboard mode" value={experienceMode} disabled={savingMode} onChange={(event) => {
            const mode = event.target.value;
            if (mode === "training" || mode === "everyday") void selectMode(mode);
          }}>
            <option value="training">Training</option>
            <option value="everyday">Everyday</option>
          </select>
        </div>
      </section>

      <section className="card weight-checkin-card">
        <div className="section-kicker">DAILY CHECK-IN</div>
        <h2>Track your weight</h2>
        <p>Save today's check-in to update your profile and three-day weight trend.</p>
        <form className="weight-checkin-form" onSubmit={(event) => void submitWeight(event)}>
          <label className="form-label">Weight in kilograms
            <input type="number" min="20" max="300" step="0.1" required value={weightInput} onChange={(event) => setWeightInput(event.target.value)} placeholder="e.g. 68.5" />
          </label>
          <button type="submit" className="button button-dark" disabled={savingWeight || !weightInput}>{savingWeight ? "Saving..." : "Save today's weight"}</button>
        </form>
        <div className="retention-hint"><Clock3 size={14} /> Dated check-ins are kept for 3 days. Your latest weight remains in your profile.</div>
      </section>
    </div>

    {!Capacitor.isNativePlatform() && <section className="card subscription-card">
      <div className="section-heading">
        <div><div className="section-kicker">SUBSCRIPTION</div><h2>{plan === "free" ? "Free plan" : plan === "pro" ? "Pro plan" : "Max plan"}</h2></div>
        <span className="soft-badge">{plan === "free" ? "Free" : plan === "pro" ? "Pro" : "Max"}</span>
      </div>
      {plan === "free" ? <>
        <p className="subscription-intro">Unlock AI-powered tracking and professional guidance.</p>
        <div className="subscription-plans">
          <div className="subscription-plan">
            <strong>Pro · ₹200<span>/month</span></strong>
            <ul>
              <li>AI meal photo analysis</li>
              <li>Food &amp; recipe database suggestions</li>
              <li>Fuel coach chat</li>
              <li>AI workout estimates</li>
            </ul>
            <button type="button" className="button button-outline" disabled={planBusy !== null} onClick={() => void onUpgrade("pro")}>
              {planBusy === "pro" ? "Opening checkout..." : "Go Pro"}
            </button>
          </div>
          <div className="subscription-plan subscription-plan-featured">
            <strong>Max · ₹500<span>/month</span></strong>
            <ul>
              <li>Everything in Pro</li>
              <li>Dietitian progress review</li>
              <li>Share progress with your dietitian</li>
            </ul>
            <button type="button" className="button button-dark" disabled={planBusy !== null} onClick={() => void onUpgrade("max")}>
              {planBusy === "max" ? "Opening checkout..." : "Go Max"}
            </button>
          </div>
        </div>
        <p className="subscription-note">Secure payments via Razorpay. Cancel anytime.</p>
      </> : <p className="subscription-active">
        You are on the <strong>{plan === "pro" ? "Pro" : "Max"}</strong> plan. Billing is managed through Razorpay — contact support to change or cancel your subscription.
      </p>}
    </section>}

    <MealRemindersCard />

    <section className="portal-settings-grid">
      <section className="card portal-settings-card">
        <div className="section-kicker">DIETITIAN ACCESS</div>
        <h2>Apply for dietitian admin</h2>
        {portalLoading && <p className="portal-muted">Checking application status...</p>}
        {portalError && <div className="form-error" role="alert">Could not load dietitian features: {portalError}. If the portal tables are missing, run the dietitian portal migration in Supabase.</div>}
        {dietitianApplication && <div className={`application-status status-${dietitianApplication.application_status}`}>
          <strong>{dietitianApplication.application_status === "pending" ? "Application pending" : dietitianApplication.application_status === "approved" ? "Application approved" : "Application declined"}</strong>
          <span>{dietitianApplication.application_status === "pending"
            ? "An owner must approve your professional credentials before dietitian tools are enabled."
            : dietitianApplication.application_status === "approved"
              ? "Your account has dietitian access."
              : "You can submit a revised application below."}</span>
        </div>}
        {!portalRoles.includes("dietitian") && !portalRoles.includes("owner") && dietitianApplication?.application_status !== "pending" && dietitianApplication?.application_status !== "approved" && <form className="portal-application-form" onSubmit={(event) => void submitDietitianApplication(event)}>
          <p>Access is granted only after owner review. Submitting an application does not grant access to user data.</p>
          <label className="form-label">Full name
            <input required minLength={2} maxLength={100} value={applicationName} onChange={(event) => setApplicationName(event.target.value)} />
          </label>
          <label className="form-label">Professional credential or registration detail
            <textarea required minLength={2} maxLength={300} rows={3} value={applicationCredential} onChange={(event) => setApplicationCredential(event.target.value)} placeholder="Provide details for owner verification" />
          </label>
          <button type="submit" className="button button-dark" disabled={applicationBusy || portalLoading}>{applicationBusy ? "Submitting..." : "Submit application"} <ArrowRight size={14} /></button>
        </form>}
      </section>

      <section className="card portal-settings-card">
        <div className="section-kicker">PROGRESS SHARING</div>
        <h2>Choose your dietitian</h2>
        <p>Only your selected, owner-approved dietitian can view your health profile and recent meal, movement, and weight progress. You can revoke access at any time.</p>
        {plan !== "max" ? <div className="portal-muted">Dietitian progress sharing requires the <strong>Max plan</strong>. Upgrade above to share your progress with a dietitian.</div> : portalLoading ? <div className="portal-muted">Loading approved dietitians...</div> : dietitianDirectory.length ? <form className="portal-share-form" onSubmit={(event) => void submitDietitianSharing(event)}>
          <label className="form-label">Approved dietitian
            <select value={selectedDietitian} required onChange={(event) => setSelectedDietitian(event.target.value)}>
              <option value="" disabled>Select a dietitian</option>
              {dietitianDirectory.map((item) => <option value={item.user_id} key={item.user_id}>{item.display_name}</option>)}
            </select>
          </label>
          <div className="portal-share-actions"><button type="submit" className="button button-dark" disabled={sharingBusy || !selectedDietitian}>{sharingBusy ? "Saving..." : sharedDietitianId ? "Update sharing" : "Share my progress"}</button></div>
        </form> : <div className="portal-muted">No approved dietitians are currently available.</div>}
        {sharedDietitianId && <div className="portal-share-actions"><button type="button" className="button button-outline" disabled={sharingBusy} onClick={() => void revokeSharing()}>Revoke access</button></div>}
        {sharedDietitianId && <div className="sharing-active"><ShieldCheck size={15} /> Progress sharing is active with {dietitianDirectory.find((item) => item.user_id === sharedDietitianId)?.display_name ?? "your selected dietitian"}.</div>}
        {sharingError && <div className="form-error" role="alert">{sharingError}</div>}
        <div className="retention-hint"><Clock3 size={14} /> Meal, movement, and weight records available for review expire after 3 days.</div>
      </section>
    </section>

    <section className="progress-section">
      <div className="section-heading">
        <div><div className="section-kicker">RECENT ACTIVITY</div><h2>Three-day progress</h2></div>
        <span className="progress-target-note">Daily targets: {goals.calories.toLocaleString()} kcal · P {goals.protein}g · C {goals.carbs}g · F {goals.fat}g</span>
      </div>
      {progressLoading && <div className="progress-message">Loading your recent progress...</div>}
      {progressError && <div className="form-error progress-error" role="alert">{progressError}</div>}
      {!progressLoading && !progressError && <div className="progress-chart-grid">
        <WeightTrendChart days={progressDays} />
        <ProgressBarChart title="Calories eaten" metric="calories" days={progressDays} target={goals.calories} color="green" unit="kcal" />
        <ProgressMacroChart days={progressDays} goals={goals} />
        <ProgressBarChart title="Activity calories" metric="activityCalories" days={progressDays} color="orange" unit="kcal" />
      </div>}
      <p className="profile-retention-note">Meals, activity logs, and dated weight check-ins are automatically removed after 3 days. Health profile details remain until you edit them.</p>
    </section>
  </div>;
}

export function ProgressBarChart({ title, metric, days, target, color, unit }: {
  title: string;
  metric: "calories" | "activityCalories";
  days: ProgressDay[];
  target?: number;
  color: string;
  unit: string;
}) {
  const maxValue = Math.max(target ?? 0, ...days.map((day) => day[metric]), 1);
  return <section className="card progress-chart-card">
    <div className="section-kicker">THREE-DAY TREND</div>
    <h3>{title}</h3>
    <div className="progress-chart-bars">
      {days.map((day) => {
        const value = day[metric];
        const height = value ? Math.max(value / maxValue * 100, 4) : 0;
        return <div className="progress-chart-column" key={day.date}>
          <strong>{value.toLocaleString()} <small>{unit}</small></strong>
          <div className="progress-bar-rail"><span className={`progress-bar-fill ${color}`} style={{ height: `${height}%` }} /></div>
          <span>{formatProgressDay(day.date)}</span>
        </div>;
      })}
    </div>
    {target !== undefined && <div className="chart-target-note">Daily goal: {target.toLocaleString()} {unit}</div>}
  </section>;
}

export function ProgressMacroChart({ days, goals }: { days: ProgressDay[]; goals: Goals }) {
  const series: Array<{ key: "protein" | "carbs" | "fat"; name: string; color: string; goal: number }> = [
    { key: "protein", name: "Protein", color: "protein", goal: goals.protein },
    { key: "carbs", name: "Carbs", color: "carbs", goal: goals.carbs },
    { key: "fat", name: "Fat", color: "fat", goal: goals.fat },
  ];
  return <section className="card progress-chart-card">
    <div className="section-kicker">THREE-DAY TREND</div>
    <h3>Macros eaten</h3>
    <div className="macro-progress-days">
      {days.map((day) => <div className="macro-progress-day" key={day.date}>
        <span>{formatProgressDay(day.date)}</span>
        <div className="macro-progress-bars">
          {series.map((item) => <div className="macro-progress-row" key={item.key}>
            <small>{item.name}</small><div className="macro-progress-rail"><span className={item.color} style={{ width: `${Math.min(day[item.key] / item.goal * 100, 100)}%` }} /></div><strong>{day[item.key]}g</strong>
          </div>)}
        </div>
      </div>)}
    </div>
    <div className="chart-target-note">Bars show progress toward your saved daily macro goals.</div>
  </section>;
}

export function WeightTrendChart({ days }: { days: ProgressDay[] }) {
  const points = days.flatMap((day, index) => day.weightKg === null ? [] : [{ x: 18 + index * 132, weight: day.weightKg }]);
  const values = points.map((point) => point.weight);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const coordinates = points.map((point) => ({
    x: point.x,
    y: values.length < 2 || high === low ? 75 : 125 - ((point.weight - low) / (high - low)) * 95,
  }));
  return <section className="card progress-chart-card">
    <div className="section-kicker">THREE-DAY TREND</div>
    <h3>Weight check-ins</h3>
    {points.length ? <>
      <svg className="weight-chart" viewBox="0 0 300 150" role="img" aria-label="Weight check-ins over the last three days">
        {[30, 75, 120].map((y) => <line key={y} x1="10" x2="290" y1={y} y2={y} className="weight-chart-gridline" />)}
        {coordinates.length > 1 && <polyline points={coordinates.map((point) => `${point.x},${point.y}`).join(" ")} className="weight-chart-line" />}
        {coordinates.map((point, index) => <g key={point.x}>
          <circle cx={point.x} cy={point.y} r="5" className="weight-chart-point" />
          <text x={point.x} y={point.y - 12} textAnchor="middle" className="weight-chart-value">{values[index].toFixed(1)}</text>
        </g>)}
      </svg>
      <div className="weight-chart-dates">{days.map((day) => <span key={day.date}>{formatProgressDay(day.date)}</span>)}</div>
      <div className="chart-target-note">Weight is shown in kilograms.</div>
    </> : <div className="progress-empty">Add a daily check-in to see your weight trend.</div>}
  </section>;
}
