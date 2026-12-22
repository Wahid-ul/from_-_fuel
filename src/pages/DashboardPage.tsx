import { Activity as ActivityIcon, ArrowRight, BedDouble, Camera, Check, Clock3, Dumbbell, Flame, Heart, Leaf, Plus, Salad, Settings2, Sparkles, Upload } from "lucide-react";
import { BalanceRow, MacroCard, MealRow } from "../features/nutrition/cards";
import { EverydayActivityCard, EverydayMovementPanel, FuelingCard, TrainingPanel } from "../features/training/panels";
import type { ActivityLog, ActivityMode, ExperienceMode, Goals, Meal, Tab } from "../types";

export function DashboardPage({ tab, experienceMode, activityMode, userName, totals, goals, netCalories, caloriesRemaining, activityTotals, meals, activities, workoutDone, coachMessage, photoBusy, onNavigate, onActivityModeChange, onEditGoals, onLogMeal, onLogActivity, onUploadPhoto, onStartWorkout, onToggleRecovery }: {
  tab: Tab;
  experienceMode: ExperienceMode;
  activityMode: ActivityMode;
  userName: string;
  totals: { calories: number; protein: number; carbs: number; fat: number };
  goals: Goals;
  netCalories: number;
  caloriesRemaining: number;
  activityTotals: { calories: number; minutes: number };
  meals: Meal[];
  activities: ActivityLog[];
  workoutDone: boolean;
  coachMessage: string;
  photoBusy: boolean;
  onNavigate: (tab: Tab) => void;
  onActivityModeChange: (mode: ActivityMode) => void;
  onEditGoals: () => void;
  onLogMeal: () => void;
  onLogActivity: () => void;
  onUploadPhoto: () => void;
  onStartWorkout: () => void;
  onToggleRecovery: () => void;
}) {
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{tab === "training" ? experienceMode === "training" ? (activityMode === "gym" ? "YOUR GYM-DAY PLAN" : "YOUR REST-DAY PLAN") : "MOVEMENT THAT FITS YOUR DAY" : tab === "nutrition" ? "YOUR DAILY INTAKE" : experienceMode === "training" ? "YOUR DAILY NUTRITION" : "FOOD INTAKE & DAILY MOVEMENT"}</div>
          <h1>{tab === "training" ? experienceMode === "training" ? (activityMode === "gym" ? "Move with purpose." : "Recover with intention.") : "Make movement your own." : tab === "nutrition" ? "Eat for your goals." : `A good day starts here, ${userName}.`}</h1>
          <p>{tab === "training" ? experienceMode === "training" ? (activityMode === "gym" ? "A balanced training plan alongside your daily nutrition." : "Keep your nutrition steady and give your body room to recover.") : "Track everyday activities and see an estimate of calories used—no gym plan required." : tab === "nutrition" ? "Every meal is a small step toward your bigger picture." : "Track meals, calories, macros, and your movement in one place."}</p>
        </div>
        <div className="heading-actions">
          {experienceMode === "training" && <div className="activity-mode-switch" data-tour="tour-day-mode" role="group" aria-label="Choose today's activity mode">
            <button className={activityMode === "gym" ? "selected" : ""} aria-pressed={activityMode === "gym"} onClick={() => onActivityModeChange("gym")}><Dumbbell size={14} /> Gym day</button>
            <button className={activityMode === "rest" ? "selected" : ""} aria-pressed={activityMode === "rest"} onClick={() => onActivityModeChange("rest")}><BedDouble size={14} /> Rest day</button>
          </div>}
          <button className="button button-outline" data-tour="tour-goals" onClick={onEditGoals}><Settings2 size={16} /> Edit goals</button>
          {experienceMode === "everyday" && <button className="button button-outline" onClick={onLogActivity}><Plus size={16} /> Log activity</button>}
          <button className="button button-dark" data-tour="tour-log-meal" onClick={onLogMeal}><Plus size={17} /> Log a meal</button>
        </div>
      </div>

      <div className="overview-grid">
        <section className="primary-column">
          {tab === "training" ? (
            experienceMode === "training"
              ? <TrainingPanel
                mode={activityMode}
                workoutDone={workoutDone}
                workouts={activities.filter((activity) => Boolean(activity.workoutDetails))}
                onStart={() => activityMode === "gym" ? onStartWorkout() : onToggleRecovery()}
              />
              : <EverydayMovementPanel activities={activities} totals={activityTotals} onAdd={onLogActivity} />
          ) : (
            <>
              <section className="card calorie-card" data-tour="tour-calories">
                <div className="card-title-row">
                  <div><div className="section-kicker">DAILY ENERGY</div><h2>Calories</h2></div>
                  <span className="soft-badge"><Flame size={14} /> Today's fuel</span>
                </div>
                <div className="calorie-overview">
                  <div className="calorie-number"><strong>{totals.calories.toLocaleString()}</strong><span>kcal eaten</span></div>
                  <div className="calorie-rest"><span className="progress-ring"><svg viewBox="0 0 42 42"><circle cx="21" cy="21" r="17" /><circle className="ring-value" cx="21" cy="21" r="17" style={{ strokeDasharray: `${Math.max(0, Math.min(netCalories / goals.calories, 1)) * 107} 107` }} /></svg><Check size={14} /></span><span><strong>{Math.abs(caloriesRemaining).toLocaleString()}</strong><small>{caloriesRemaining < 0 ? "kcal over" : "kcal left"}</small></span></div>
                </div>
                <div className="calorie-track"><span style={{ width: `${Math.max(0, Math.min(netCalories / goals.calories, 1)) * 100}%` }} /></div>
                <div className="track-caption"><span>Net after activity</span><span>Daily goal <strong>{goals.calories.toLocaleString()} kcal</strong></span></div>
                <div className="calorie-footer"><span><span className="mini-dot eaten-dot" /> Eaten <strong>{totals.calories.toLocaleString()} kcal</strong></span><span><span className="mini-dot remaining-dot" /> Activity <strong>−{activityTotals.calories.toLocaleString()} kcal</strong></span><span>Net <strong>{netCalories.toLocaleString()} kcal</strong></span></div>
              </section>

              <section className="macro-section" data-tour="tour-macros">
                <div className="section-heading"><div><div className="section-kicker">THE BUILDING BLOCKS</div><h2>Macros at a glance</h2></div><button className="text-button" data-tour="tour-full-breakdown" onClick={() => onNavigate("nutrition")}>Full breakdown <ArrowRight size={15} /></button></div>
                <div className="macro-grid">
                  <MacroCard label="Protein" current={totals.protein} target={goals.protein} unit="g" color="green" icon={<span className="macro-icon protein-icon"><Dumbbell size={16} /></span>} />
                  <MacroCard label="Carbs" current={totals.carbs} target={goals.carbs} unit="g" color="orange" icon={<span className="macro-icon carb-icon"><Leaf size={17} /></span>} />
                  <MacroCard label="Healthy fats" current={totals.fat} target={goals.fat} unit="g" color="purple" icon={<span className="macro-icon fat-icon"><Heart size={16} /></span>} />
                </div>
              </section>

              <section className="card meals-card" data-tour="tour-meals">
                <div className="section-heading meals-heading"><div><div className="section-kicker">FUEL YOUR DAY</div><h2>Today's meals <span className="count-pill">{meals.length}</span></h2></div><button className="text-button" onClick={onLogMeal}>Add meal <Plus size={15} /></button></div>
                {meals.length ? <div className="meal-list">{meals.map((meal) => <MealRow key={meal.id} meal={meal} />)}</div> : <div className="empty-meals"><Salad size={23} /><span>No meals logged yet. Add your first meal to get started.</span></div>}
                <div className="photo-prompt" data-tour="tour-photo"><span className="photo-prompt-icon"><Camera size={17} /></span><span><strong>Snap a meal, know your macros.</strong><small>Upload a photo for an AI-powered nutrition estimate.</small></span><button onClick={onUploadPhoto} disabled={photoBusy}><Upload size={15} /> {photoBusy ? "Analyzing..." : "Upload photo"}</button></div>
              </section>
            </>
          )}
        </section>

        <aside className="right-column">
          {tab !== "training" && (
            <section className="card balance-card">
              <div className="section-kicker">TODAY'S BALANCE</div><h2>{netCalories >= goals.calories * 0.8 ? "You're on track" : "Building momentum"}</h2>
              <p className="balance-intro">A quick look at how today lines up with your goals.</p>
              <BalanceRow label="Net calories" current={netCalories} target={goals.calories} unit="kcal" color="green" />
              <BalanceRow label="Protein" current={totals.protein} target={goals.protein} unit="g" color="blue" />
              <BalanceRow label="Carbs" current={totals.carbs} target={goals.carbs} unit="g" color="orange" />
              <BalanceRow label="Healthy fats" current={totals.fat} target={goals.fat} unit="g" color="purple" />
              <div className="balance-note"><Sparkles size={15} /><span>{coachMessage}</span></div>
            </section>
          )}
          <FuelingCard
            totals={totals}
            goals={goals}
            remainingCalories={caloriesRemaining}
            burnedCalories={activityTotals.calories}
            onLogMeal={onLogMeal}
          />
          {experienceMode === "training" ? <section className="card workout-card" data-tour="tour-movement">
            <div className="workout-card-header"><span className="workout-icon">{activityMode === "gym" ? <Dumbbell size={18} /> : <BedDouble size={18} />}</span><span className="workout-label">{activityMode === "gym" ? "GYM-DAY MOVEMENT" : "REST-DAY RECOVERY"}</span><button className="more-button" aria-label="View today's plan" onClick={() => onNavigate("training")}><ArrowRight size={17} /></button></div>
            <h2>{activityMode === "gym" ? "Strength + a little sweat" : "Recovery is part of the plan"}</h2>
            <p>{activityMode === "gym" ? "A full-body strength session and an easy walk. Adjust the pace to how you feel." : "No workout required today. Rest, or choose gentle movement if it feels good."}</p>
            {activityMode === "gym" ? <>
              <div className="workout-details"><span><Clock3 size={15} /> 45 min</span><span><ActivityIcon size={15} /> Moderate</span></div>
              <div className="workout-plan-row"><span className="plan-dot strength-dot" /><span><strong>Full-body strength</strong><small>30 min · 4 exercises</small></span><span className="plan-duration">30 min</span></div>
              <div className="workout-plan-row"><span className="plan-dot cardio-dot" /><span><strong>Optional easy walk</strong><small>Comfortable, conversational pace</small></span><span className="plan-duration">15 min</span></div>
              <button className={`button ${workoutDone ? "button-complete" : "button-dark"} workout-cta`} onClick={onStartWorkout}>{workoutDone ? <><Check size={16} /> Track another workout</> : <>Track today's workout <ArrowRight size={16} /></>}</button>
              <p className="recommendation-note">Build toward weekly activity guidelines gradually. Exercise is not a way to compensate for food.</p>
            </> : <>
              <div className="workout-details"><span><Heart size={15} /> Recovery</span><span><ActivityIcon size={15} /> Optional gentle movement</span></div>
              <div className="workout-plan-row"><span className="plan-dot cardio-dot" /><span><strong>Easy walk or mobility</strong><small>Only if it feels comfortable</small></span><span className="plan-duration">Optional</span></div>
              <div className="workout-plan-row"><span className="plan-dot strength-dot" /><span><strong>Fuel, hydrate, rest</strong><small>Keep your usual nutrition goals</small></span><span className="plan-duration">Today</span></div>
              <button className={`button ${workoutDone ? "button-complete" : "button-outline"} workout-cta`} onClick={onToggleRecovery}>{workoutDone ? <><Check size={16} /> Recovery checked in</> : <>Mark recovery day <Check size={16} /></>}</button>
              <p className="recommendation-note">Rest days are a normal part of training. You don't need to earn or burn your food.</p>
            </>}
          </section> : <EverydayActivityCard activities={activities} totals={activityTotals} onAdd={onLogActivity} />}
          <div className="privacy-card" data-tour="tour-privacy"><span className="privacy-icon"><Clock3 size={16} /></span><span><strong>Your privacy, built in</strong><small>Meal and activity logs, photos, and workout details expire after 3 days.</small></span></div>
        </aside>
      </div>
      <footer className="page-footer"><span>Be consistent, not perfect. You’ve got this.</span><button onClick={onEditGoals}>Personalize your plan <ArrowRight size={14} /></button></footer>
    </>
  );
}
