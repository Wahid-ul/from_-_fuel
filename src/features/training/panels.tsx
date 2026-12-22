import type { ReactNode } from "react";
import { Activity as ActivityIcon, ArrowRight, ArrowUpRight, Bike, BedDouble, Check, Clock3, Dumbbell, Flame, Footprints, Heart, Plus, Salad } from "lucide-react";
import { activityOptions } from "../../lib/constants";
import type { ActivityLog, ActivityMode, Goals } from "../../types";

export function EverydayActivityCard({ activities, totals, onAdd }: { activities: ActivityLog[]; totals: { calories: number; minutes: number }; onAdd: () => void }) {
  return <section className="card everyday-activity-card" data-tour="tour-movement">
    <div className="workout-card-header"><span className="workout-icon"><Footprints size={18} /></span><span className="workout-label">DAILY CALORIE UTILIZATION</span><button className="more-button" aria-label="Open everyday movement" onClick={onAdd}><Plus size={17} /></button></div>
    <h2>Spend your day moving</h2>
    <p>Log everyday activities to see estimated calories used. This is separate from your food goal.</p>
    <div className="utilization-stat"><strong>{totals.calories.toLocaleString()}</strong><span>estimated activity kcal</span></div>
    <div className="utilization-track"><span style={{ width: `${Math.min(totals.calories / 500, 1) * 100}%` }} /></div>
    <div className="utilization-caption"><span>{totals.minutes} active minutes</span><span>{activities.length} {activities.length === 1 ? "activity" : "activities"}</span></div>
    {activities.length > 0 && <div className="activity-list compact">{activities.slice(-3).reverse().map((activity) => <ActivityRow key={activity.id} activity={activity} />)}</div>}
    <button className="button button-dark workout-cta" onClick={onAdd}><Plus size={15} /> Log everyday activity</button>
    <p className="recommendation-note">Calorie-use figures are rough estimates, not a reason to restrict food or compensate for eating.</p>
  </section>;
}

export function EverydayMovementPanel({ activities, totals, onAdd }: { activities: ActivityLog[]; totals: { calories: number; minutes: number }; onAdd: () => void }) {
  return <section className="card everyday-movement-panel">
    <div className="everyday-cover">
      <div className="training-cover-orb" />
      <div className="training-cover-label"><span>DAILY MOVEMENT · YOUR WAY</span><strong>Every step<br />counts.</strong></div>
      <div className="training-cover-stamp"><Footprints size={22} /></div>
    </div>
    <div className="training-body">
      <div className="training-session-title"><div><div className="section-kicker">NO GYM ROUTINE REQUIRED</div><h2>Movement that fits real life</h2></div><span className="soft-badge"><ActivityIcon size={14} /> Flexible</span></div>
      <p className="training-description">Walking to the store, cycling to work, dancing, taking the stairs, or doing chores all count as movement. Choose what feels right for your day.</p>
      <div className="everyday-stats">
        <div><strong>{totals.calories.toLocaleString()}</strong><span>estimated activity kcal</span></div>
        <div><strong>{totals.minutes}</strong><span>minutes logged today</span></div>
      </div>
      <div className="section-heading movement-log-heading"><div><div className="section-kicker">YOUR MOVEMENT LOG</div><h2>Today's activities</h2></div><button className="text-button" onClick={onAdd}><Plus size={15} /> Log activity</button></div>
      {activities.length ? <div className="activity-list">{activities.slice().reverse().map((activity) => <ActivityRow key={activity.id} activity={activity} />)}</div> : <div className="activity-empty"><Footprints size={21} /><span>No activities logged yet. Everyday movement is optional—start with what you already do.</span></div>}
      <div className="everyday-suggestions">
        <div className="section-kicker">IDEAS FOR EVERYDAY MOVEMENT</div>
        <div className="suggestion-chips"><span><Footprints size={14} /> Walking</span><span><Bike size={14} /> Cycling</span><span><ActivityIcon size={14} /> Chores</span><span><Heart size={14} /> Yoga & stretching</span><span><ArrowUpRight size={14} /> Stairs</span></div>
      </div>
      <div className="training-footnote"><Heart size={15} /> Activity calorie estimates are approximate and vary by person. Keep them separate from food intake; you don't need to earn or burn your meals.</div>
    </div>
  </section>;
}

export function ActivityRow({ activity }: { activity: ActivityLog }) {
  const label = activityOptions.find((option) => option.value === activity.activityType)?.label ?? "Activity";
  const ActivityGlyph = activity.activityType === "cycling" ? Bike : activity.activityType === "strength" ? Dumbbell : activity.activityType === "yoga" ? Heart : Footprints;
  const workoutSummary = activity.workoutDetails?.exercises
    .map((exercise) => `${exercise.name} ${exercise.sets}×${exercise.reps}${exercise.weightKg ? ` @ ${exercise.weightKg}kg` : ""}`)
    .join(" · ");
  return <div className="activity-row">
    <span className="activity-row-icon"><ActivityGlyph size={16} /></span>
    <span className="activity-row-name"><strong>{label}</strong><small title={workoutSummary}>{activity.time} · {activity.durationMinutes} min{workoutSummary ? ` · ${workoutSummary}` : ""}</small></span>
    <strong className="activity-row-calories">~{activity.caloriesBurned} kcal</strong>
  </div>;
}

export function FuelingCard({ totals, goals, remainingCalories, burnedCalories, onLogMeal }: {
  totals: Goals;
  goals: Goals;
  remainingCalories: number;
  burnedCalories: number;
  onLogMeal: () => void;
}) {
  return <section className="card fueling-card">
    <div className="fueling-heading">
      <span className="fueling-icon"><Salad size={17} /></span>
      <div><div className="section-kicker">FUEL YOUR DAY</div><h2>Calories & macros</h2></div>
    </div>
    <div className="fueling-calories">
      <span><strong>{totals.calories.toLocaleString()}</strong><small>kcal eaten</small></span>
      <span><strong>{Math.abs(remainingCalories).toLocaleString()}</strong><small>{remainingCalories < 0 ? "kcal over" : "kcal remaining"}</small></span>
    </div>
    <div className="fueling-macros">
      <FuelMacro label="Protein" current={totals.protein} target={goals.protein} color="green" />
      <FuelMacro label="Carbs" current={totals.carbs} target={goals.carbs} color="orange" />
      <FuelMacro label="Fat" current={totals.fat} target={goals.fat} color="purple" />
    </div>
    <div className="fueling-offset"><ActivityIcon size={13} /><span>Activity offset: <strong>{burnedCalories.toLocaleString()} kcal</strong></span></div>
    <button className="button button-dark fueling-button" onClick={onLogMeal}><Plus size={15} /> Add food & macros</button>
    <p className="fueling-note">Food logs update eaten calories and macro targets. Activity offsets calories only; macros stay based on food.</p>
  </section>;
}

export function FuelMacro({ label, current, target, color }: { label: string; current: number; target: number; color: string }) {
  const remaining = Math.max(target - current, 0);
  const progress = Math.max(0, Math.min(current / target, 1)) * 100;
  return <div className="fuel-macro">
    <div><span>{label}</span><strong>{current}<small>/{target}g</small></strong></div>
    <div className={`fuel-macro-track ${color}-track`}><span style={{ width: `${progress}%` }} /></div>
    <small className="fuel-macro-left">{remaining ? `${remaining}g to goal` : "Target reached"}</small>
  </div>;
}

export function TrainingPanel({ mode, workoutDone, workouts, onStart }: {
  mode: ActivityMode;
  workoutDone: boolean;
  workouts: ActivityLog[];
  onStart: () => void;
}) {
  const gymDay = mode === "gym";
  return <section className="card training-detail-card">
    <div className={`training-cover ${gymDay ? "" : "rest-cover"}`}><div className="training-cover-orb" /><div className="training-cover-label"><span>{gymDay ? "TODAY'S GYM-DAY SESSION" : "TODAY'S RECOVERY PLAN"}</span><strong>{gymDay ? <>Build strength.<br />Keep it simple.</> : <>Make space<br />to recover.</>}</strong></div><div className="training-cover-stamp">{gymDay ? <Dumbbell size={22} /> : <BedDouble size={22} />}</div></div>
    <div className="training-body">
      <div className="training-session-title"><div><div className="section-kicker">{gymDay ? "FULL BODY · BEGINNER FRIENDLY" : "REST DAY · YOUR PACE"}</div><h2>{gymDay ? "Strength + a little sweat" : "Recovery is training, too"}</h2></div><span className="soft-badge">{gymDay ? <><Clock3 size={14} /> 45 min</> : <><Heart size={14} /> Rest day</>}</span></div>
      <p className="training-description">{gymDay ? "A balanced session to build strength, followed by optional easy cardio. Choose weights that let you finish each set with good form." : "Take a day away from structured training. Gentle walking or mobility is optional—rest completely if that feels better."}</p>
      {gymDay ? <>
        <div className="training-stat-row"><span><ActivityIcon size={16} /> Moderate intensity</span><span><Flame size={16} /> Move at your pace</span></div>
        <div className="exercise-list">
          <Exercise number="01" name="Goblet squat" detail="3 sets · 8–10 reps" icon={<Dumbbell size={17} />} />
          <Exercise number="02" name="Dumbbell chest press" detail="3 sets · 8–10 reps" icon={<Dumbbell size={17} />} />
          <Exercise number="03" name="Seated cable row" detail="3 sets · 10–12 reps" icon={<Dumbbell size={17} />} />
          <Exercise number="04" name="Romanian deadlift" detail="3 sets · 8–10 reps" icon={<Dumbbell size={17} />} />
          <Exercise number="05" name="Optional easy-paced walk" detail="Up to 15 minutes · conversational pace" icon={<Footprints size={17} />} />
        </div>
      </> : <>
        <div className="training-stat-row"><span><Heart size={16} /> Recovery focus</span><span><Salad size={16} /> Keep nutrition steady</span></div>
        <div className="exercise-list">
          <Exercise number="01" name="Take a full rest day" detail="No planned workout required" icon={<BedDouble size={17} />} />
          <Exercise number="02" name="Optional gentle walk" detail="Only if comfortable · your own pace" icon={<Footprints size={17} />} />
          <Exercise number="03" name="Hydrate and eat regularly" detail="Continue your personal nutrition plan" icon={<Salad size={17} />} />
        </div>
      </>}
      <div className="training-footnote"><Heart size={15} /> {gymDay ? "Rest between sets and stop if something hurts. This is general fitness guidance, not medical advice." : "Rest is a normal part of training. You don't need to earn or burn your food."}</div>
      <button className={`button ${workoutDone ? "button-complete" : gymDay ? "button-dark" : "button-outline"} training-start`} onClick={onStart}>{gymDay ? workoutDone ? <><Check size={16} /> Track another workout</> : <>Track today's workout <ArrowRight size={16} /></> : workoutDone ? <><Check size={16} /> Recovery day checked in</> : <>Mark recovery day <Check size={16} /></>}</button>
      {gymDay && workouts.length > 0 && <div className="activity-list compact workout-history">{workouts.slice(-3).reverse().map((activity) => <ActivityRow key={activity.id} activity={activity} />)}</div>}
    </div>
  </section>;
}

export function Exercise({ number, name, detail, icon }: { number: string; name: string; detail: string; icon: ReactNode }) {
  return <div className="exercise-row"><span className="exercise-number">{number}</span><span className="exercise-icon">{icon}</span><span className="exercise-text"><strong>{name}</strong><small>{detail}</small></span><Check className="exercise-check" size={17} /></div>;
}
