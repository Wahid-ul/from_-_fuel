import { useState, useEffect } from "react";
import type { FormEvent } from "react";
import { Clock3, ShieldCheck, Users } from "lucide-react";
import { dailyGoalsMet } from "../../lib/utils";
import type { DietitianApplicationRow, Goals, PortalRole, SharedClient } from "../../types";

export function DietitianPortalPage({ roles, applications, clients, loading, error, onDecide, onSaveGoals, onReview }: {
  roles: PortalRole[];
  applications: DietitianApplicationRow[];
  clients: SharedClient[];
  loading: boolean;
  error: string;
  onDecide: (userId: string, approve: boolean) => Promise<boolean>;
  onSaveGoals: (userId: string, goals: Goals) => Promise<boolean>;
  onReview: (userId: string, reviewDate: string, approve: boolean, remark: string) => Promise<boolean>;
}) {
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const isOwner = roles.includes("owner");
  const isDietitian = roles.includes("dietitian");

  async function decide(userId: string, approve: boolean) {
    setBusyUserId(userId);
    try {
      await onDecide(userId, approve);
    } finally {
      setBusyUserId(null);
    }
  }

  return <div className="portal-page">
    <div className="page-heading">
      <div><div className="eyebrow">PRIVATE HEALTH WORKSPACE</div><h1>Dietitian admin</h1><p>Manage applications and review only the users who explicitly share their progress with you.</p></div>
      <span className="portal-security-badge"><ShieldCheck size={15} /> Access controlled</span>
    </div>
    <div className="retention-hint portal-retention"><Clock3 size={14} /> Progress logs, reviews, and notifications are available for 3 days. Approved days require every target to be within ±10%.</div>
    {error && <div className="form-error" role="alert">Could not load dietitian data: {error}</div>}
    {isOwner && <section className="portal-section">
      <div className="section-heading"><div><div className="section-kicker">OWNER REVIEW</div><h2>Dietitian applications</h2></div><span className="soft-badge">{applications.length} pending</span></div>
      {loading && <div className="card portal-empty">Loading applications...</div>}
      {!loading && !error && !applications.length && <div className="card portal-empty">No dietitian applications are awaiting review.</div>}
      {!loading && applications.length > 0 && <div className="application-list">
        {applications.map((application) => <article className="card application-card" key={application.user_id}>
          <div className="application-card-copy">
            <div className="application-title"><strong>{application.full_name}</strong><span>{application.email}</span></div>
            <p>{application.credential}</p>
            <small>Submitted {new Date(application.submitted_at).toLocaleDateString()}</small>
          </div>
          <div className="application-actions">
            <button className="button button-outline" disabled={busyUserId === application.user_id} onClick={() => void decide(application.user_id, false)}>{busyUserId === application.user_id ? "Saving..." : "Decline"}</button>
            <button className="button button-dark" disabled={busyUserId === application.user_id} onClick={() => void decide(application.user_id, true)}>{busyUserId === application.user_id ? "Saving..." : "Approve"}</button>
          </div>
        </article>)}
      </div>}
    </section>}
    {isDietitian && <section className="portal-section">
      <div className="section-heading"><div><div className="section-kicker">SHARED USERS</div><h2>Client progress</h2></div><span className="soft-badge"><Users size={13} /> {clients.length} assigned</span></div>
      {loading && <div className="card portal-empty">Loading shared user progress...</div>}
      {!loading && !error && !clients.length && <div className="card portal-empty"><Users size={20} /><strong>No shared users yet.</strong><span>Users can find approved dietitians and enable sharing from Profile & progress.</span></div>}
      {!loading && clients.map((client) => <DietitianClientCard key={client.userId} client={client} onSaveGoals={onSaveGoals} onReview={onReview} />)}
    </section>}
    {!isOwner && !isDietitian && <div className="form-error" role="alert">This account does not have dietitian-admin access.</div>}
  </div>;
}

export function DietitianClientCard({ client, onSaveGoals, onReview }: {
  client: SharedClient;
  onSaveGoals: (userId: string, goals: Goals) => Promise<boolean>;
  onReview: (userId: string, reviewDate: string, approve: boolean, remark: string) => Promise<boolean>;
}) {
  const [editingGoals, setEditingGoals] = useState(false);
  const [goalForm, setGoalForm] = useState(client.goals);
  const [savingGoals, setSavingGoals] = useState(false);
  const [selectedDate, setSelectedDate] = useState(client.progressDays[client.progressDays.length - 1]?.date ?? "");
  const [remark, setRemark] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  useEffect(() => {
    setGoalForm(client.goals);
    if (!client.progressDays.some((day) => day.date === selectedDate)) {
      setSelectedDate(client.progressDays[client.progressDays.length - 1]?.date ?? "");
    }
  }, [client.goals, client.progressDays, selectedDate]);

  const selectedDay = client.progressDays.find((day) => day.date === selectedDate);
  const selectedReview = client.reviews.find((review) => review.review_date === selectedDate);
  const selectedDayMeetsGoals = selectedDay ? dailyGoalsMet(selectedDay, client.goals) : false;

  async function submitGoals(event: FormEvent) {
    event.preventDefault();
    setSavingGoals(true);
    try {
      if (await onSaveGoals(client.userId, goalForm)) setEditingGoals(false);
    } finally {
      setSavingGoals(false);
    }
  }

  async function submitReview(approve: boolean) {
    if (!selectedDay || (approve && !selectedDayMeetsGoals)) return;
    setReviewBusy(true);
    try {
      if (await onReview(client.userId, selectedDate, approve, remark)) setRemark("");
    } finally {
      setReviewBusy(false);
    }
  }

  return <article className="card shared-client-card">
    <div className="shared-client-heading">
      <div><div className="section-kicker">SHARED PROFILE</div><h3>{client.profile.fullName || client.username}</h3><span>{client.username}</span></div>
      <button className="button button-outline" onClick={() => setEditingGoals((editing) => !editing)}>{editingGoals ? "Cancel" : "Edit goals"}</button>
    </div>
    <div className="client-health-details">
      <span>Height <strong>{client.profile.heightCm === null ? "—" : `${client.profile.heightCm} cm`}</strong></span>
      <span>Weight <strong>{client.profile.weightKg === null ? "—" : `${client.profile.weightKg} kg`}</strong></span>
      <span>Date of birth <strong>{client.profile.dateOfBirth ? new Date(`${client.profile.dateOfBirth}T12:00:00`).toLocaleDateString() : "—"}</strong></span>
      <span>Activity <strong>{client.profile.activityLevel || "—"}</strong></span>
      <span>Fitness goal <strong>{client.profile.fitnessGoal || "—"}</strong></span>
    </div>
    {editingGoals && <form className="client-goals-form" onSubmit={(event) => void submitGoals(event)}>
      {([
        ["calories", "Calories", "kcal"],
        ["protein", "Protein", "g"],
        ["carbs", "Carbs", "g"],
        ["fat", "Fat", "g"],
      ] as const).map(([field, label, unit]) => <label className="form-label" key={field}>{label} ({unit})
        <input type="number" min="1" step="1" required value={goalForm[field]} onChange={(event) => setGoalForm({ ...goalForm, [field]: Number(event.target.value) })} />
      </label>)}
      <button type="submit" className="button button-dark" disabled={savingGoals}>{savingGoals ? "Saving..." : "Save targets and notify user"}</button>
    </form>}
    <div className="client-target-summary">Targets: {client.goals.calories.toLocaleString()} net kcal · P {client.goals.protein}g · C {client.goals.carbs}g · F {client.goals.fat}g</div>
    <div className="client-days">
      {client.progressDays.map((day) => {
        const meets = dailyGoalsMet(day, client.goals);
        const review = client.reviews.find((item) => item.review_date === day.date);
        return <button type="button" className={`client-day ${selectedDate === day.date ? "selected" : ""}`} key={day.date} onClick={() => setSelectedDate(day.date)}>
          <span className="client-day-date">{new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
          <span>Net kcal <strong>{(day.calories - day.activityCalories).toLocaleString()}</strong></span>
          <span>Food kcal <strong>{day.calories.toLocaleString()}</strong></span>
          <span>Activity kcal <strong>{day.activityCalories.toLocaleString()}</strong></span>
          <span>P / C / F <strong>{Math.round(day.protein)} / {Math.round(day.carbs)} / {Math.round(day.fat)}g</strong></span>
          <span>Weight <strong>{day.weightKg === null ? "—" : `${day.weightKg} kg`}</strong></span>
          <span className={`client-day-status ${review?.status === "approved" ? "approved" : meets ? "meets" : "not-met"}`}>
            {review?.status === "approved" ? "Approved" : review ? "Feedback sent" : meets ? "Within range" : "Not within range"}
          </span>
        </button>;
      })}
    </div>
    {selectedDay && <div className="client-review-panel">
      <div className="client-review-heading">
        <div><strong>Review {new Date(`${selectedDate}T12:00:00`).toLocaleDateString()}</strong><span>Net calories and each macro must be within 10% of target.</span></div>
        {selectedReview && <span className={`review-status ${selectedReview.status}`}>{selectedReview.status === "approved" ? "Approved" : "Needs attention"}</span>}
      </div>
      <label className="form-label">Remark for the user
        <textarea rows={3} maxLength={1000} value={remark} onChange={(event) => setRemark(event.target.value)} placeholder="Optional feedback or context (up to 1000 characters)" />
      </label>
      {selectedReview?.remark && <div className="previous-review-remark"><strong>Latest remark</strong><span>{selectedReview.remark}</span></div>}
      <div className="client-review-actions">
        <button type="button" className="button button-outline" disabled={reviewBusy} onClick={() => void submitReview(false)}>{reviewBusy ? "Sending..." : "Send feedback"}</button>
        <button type="button" className="button button-dark" disabled={reviewBusy || !selectedDayMeetsGoals} title={!selectedDayMeetsGoals ? "All targets must be within 10% before approval." : undefined} onClick={() => void submitReview(true)}>{reviewBusy ? "Sending..." : "Approve day"}</button>
      </div>
      {!selectedDayMeetsGoals && <small className="review-threshold-note">Approval is disabled because one or more targets are outside the ±10% range.</small>}
    </div>}
  </article>;
}
