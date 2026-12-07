import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  Activity, ArrowRight, ArrowUpRight, Bell, Camera, Check, CircleHelp,
  Clock3, Dumbbell, Flame, Footprints, Heart, Home, Leaf, LogOut, Plus,
  Salad, Settings2, Sparkles, Upload, UserRound, X,
} from "lucide-react";
import { supabase } from "./lib/supabase";

type Meal = {
  id: string;
  name: string;
  time: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  photoPath?: string;
  isEstimate?: boolean;
  expiresAt: number;
};
type Goals = { calories: number; protein: number; carbs: number; fat: number };
type Tab = "overview" | "nutrition" | "training";

const initialGoals: Goals = { calories: 2100, protein: 145, carbs: 220, fat: 65 };
const sampleMeals: Meal[] = [
  { id: "sample-1", name: "Greek yogurt & berries", time: "8:15 AM", calories: 320, protein: 24, carbs: 38, fat: 8, expiresAt: Date.now() + 86400000 },
  { id: "sample-2", name: "Chicken quinoa bowl", time: "12:40 PM", calories: 540, protein: 42, carbs: 58, fat: 16, expiresAt: Date.now() + 86400000 },
  { id: "sample-3", name: "Protein shake", time: "3:20 PM", calories: 180, protein: 30, carbs: 8, fat: 3, expiresAt: Date.now() + 86400000 },
];
const expiration = 3 * 24 * 60 * 60 * 1000;

function readStored<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) as T : fallback;
  } catch {
    return fallback;
  }
}

function App() {
  const [tab, setTab] = useState<Tab>("overview");
  const [meals, setMeals] = useState<Meal[]>(() => readStored("formfuel-meals", sampleMeals).filter((meal) => meal.expiresAt > Date.now()));
  const [goals, setGoals] = useState<Goals>(() => readStored("formfuel-goals", initialGoals));
  const [showMealForm, setShowMealForm] = useState(false);
  const [showGoals, setShowGoals] = useState(false);
  const [session, setSession] = useState<{ email: string; userId: string } | null>(null);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [workoutDone, setWorkoutDone] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const demoMode = !supabase;
  const localOnly = !session;
  const totals = useMemo(() => meals.reduce((sum, meal) => ({
    calories: sum.calories + meal.calories,
    protein: sum.protein + meal.protein,
    carbs: sum.carbs + meal.carbs,
    fat: sum.fat + meal.fat,
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 }), [meals]);

  const coachMessage = totals.calories >= goals.calories
    ? "You've reached your calorie target. Keep your planned movement comfortable—exercise doesn't need to compensate for food."
    : totals.protein < goals.protein * 0.8
      ? `A protein-rich meal or snack could help you work toward your ${goals.protein}g daily protein target.`
      : totals.carbs < goals.carbs * 0.8
        ? `You have room for more carbohydrates to support energy and your ${goals.carbs}g daily target.`
        : totals.fat < goals.fat * 0.8
          ? `Consider adding a source of healthy fats as you work toward your ${goals.fat}g daily target.`
          : "Your logged macros are close to today's targets. Keep checking in as you log the rest of your meals.";

  useEffect(() => {
    if (localOnly) localStorage.setItem("formfuel-meals", JSON.stringify(meals));
  }, [localOnly, meals]);
  useEffect(() => {
    if (localOnly) localStorage.setItem("formfuel-goals", JSON.stringify(goals));
  }, [localOnly, goals]);
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }
    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setToast(error.message);
      setSession(data.session?.user.email ? { email: data.session.user.email, userId: data.session.user.id } : null);
      setAuthLoading(false);
    }).catch((sessionError: unknown) => {
      if (!active) return;
      setToast(sessionError instanceof Error ? sessionError.message : "Could not check your account session.");
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession?.user.email ? { email: currentSession.user.email, userId: currentSession.user.id } : null);
      setAuthLoading(false);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!supabase) return;
    if (!session) {
      setMeals(readStored("formfuel-meals", sampleMeals).filter((meal) => meal.expiresAt > Date.now()));
      setGoals(readStored("formfuel-goals", initialGoals));
      return;
    }
    let active = true;
    async function loadAccountData() {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const [mealResult, profileResult] = await Promise.all([
        supabase!.from("meal_logs").select("id,name,calories,protein,carbs,fat,photo_path,created_at")
          .gte("created_at", startOfDay.toISOString()).order("created_at", { ascending: true }),
        supabase!.from("profiles").select("calories,protein,carbs,fat").eq("id", session!.userId).maybeSingle(),
      ]);
      if (!active) return;
      if (mealResult.error) setToast(`Could not load meal history: ${mealResult.error.message}`);
      else setMeals((mealResult.data ?? []).map((meal) => ({
        id: meal.id,
        name: meal.name,
        calories: meal.calories,
        protein: Number(meal.protein),
        carbs: Number(meal.carbs),
        fat: Number(meal.fat),
        photoPath: meal.photo_path ?? undefined,
        time: new Date(meal.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
        expiresAt: new Date(meal.created_at).getTime() + expiration,
      })));
      if (profileResult.error) setToast(`Could not load nutrition goals: ${profileResult.error.message}`);
      else if (profileResult.data) setGoals(profileResult.data);
      else {
        const { error } = await supabase!.from("profiles").upsert(
          { id: session!.userId },
          { onConflict: "id", ignoreDuplicates: true },
        );
        if (error) setToast(`Could not create your profile: ${error.message}`);
        else setGoals(initialGoals);
      }
    }
    void loadAccountData();
    return () => { active = false; };
  }, [session]);
  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3800);
    return () => window.clearTimeout(timeout);
  }, [toast]);
  useEffect(() => {
    const cleanupExpiredMeals = window.setInterval(() => {
      setMeals((previous) => previous.filter((meal) => meal.expiresAt > Date.now()));
    }, 60_000);
    return () => window.clearInterval(cleanupExpiredMeals);
  }, []);

  async function addManualMeal(meal: Omit<Meal, "id" | "time" | "expiresAt"> & { name: string }) {
    const now = new Date();
    const newMeal: Meal = {
      ...meal,
      id: crypto.randomUUID(),
      time: now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
      expiresAt: Date.now() + expiration,
    };
    if (supabase && session) {
      const { data, error } = await supabase.from("meal_logs").insert({
        name: newMeal.name, calories: newMeal.calories, protein: newMeal.protein,
        carbs: newMeal.carbs, fat: newMeal.fat,
      }).select("id").single();
      if (error) throw error;
      newMeal.id = data.id;
    }
    setMeals((previous) => [...previous, newMeal]);
    setShowMealForm(false);
    setToast("Meal added to today's nutrition.");
  }

  async function analyzePhoto(file: File) {
    if (!supabase || !session) {
      setToast(demoMode
        ? "Photo analysis needs Supabase setup. Add a meal manually in demo mode."
        : "Sign in to analyze and save meal photos.");
      return;
    }
    setBusy(true);
    let uploadedPath: string | null = null;
    try {
      const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
      uploadedPath = `${session.userId}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from("meal-photos").upload(uploadedPath, file, {
        contentType: file.type, upsert: false, cacheControl: "0",
      });
      if (uploadError) throw uploadError;
      const { data, error } = await supabase.functions.invoke("analyze-meal", {
        body: { imagePath: uploadedPath },
      });
      if (error) throw error;
      const meal = data as { name: string; calories: number; protein: number; carbs: number; fat: number };
      const now = Date.now();
      const { data: savedMeal, error: saveError } = await supabase.from("meal_logs").insert({
        name: meal.name, calories: meal.calories, protein: meal.protein,
        carbs: meal.carbs, fat: meal.fat, photo_path: uploadedPath,
      }).select("id").single();
      if (saveError) throw saveError;
      setMeals((previous) => [...previous, {
        ...meal, id: savedMeal.id, time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
        photoPath: uploadedPath!, isEstimate: true, expiresAt: now + expiration,
      }]);
      setToast("Meal photo analyzed and macros added.");
    } catch (error) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from("meal-photos").remove([uploadedPath]);
        if (cleanupError) console.error("Could not remove failed meal photo upload:", cleanupError.message);
      }
      setToast(error instanceof Error ? error.message : "Could not analyze this photo.");
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setToast(error.message);
    else {
      setSession(null);
      setMeals(readStored("formfuel-meals", sampleMeals).filter((meal) => meal.expiresAt > Date.now()));
      setGoals(readStored("formfuel-goals", initialGoals));
      setToast("Signed out.");
    }
  }

  async function saveGoals(newGoals: Goals) {
    if (supabase && session) {
      const { error } = await supabase.from("profiles").upsert(
        { id: session.userId, ...newGoals },
        { onConflict: "id" },
      );
      if (error) {
        setToast(`Could not save your goals: ${error.message}`);
        return;
      }
    }
    setGoals(newGoals);
    setShowGoals(false);
    setToast("Daily goals updated.");
  }

  if (authLoading) return <AuthLoading />;
  if (!session) return <AuthPage configured={Boolean(supabase)} />;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setTab("overview"); }}>
          <span className="brand-mark"><Activity size={21} strokeWidth={2.8} /></span>
          <span>form<span className="brand-light">&fuel</span></span>
        </a>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          <NavButton active={tab === "overview"} onClick={() => setTab("overview")} icon={<Home size={18} />} label="Overview" />
          <NavButton active={tab === "nutrition"} onClick={() => setTab("nutrition")} icon={<Salad size={18} />} label="Nutrition" />
          <NavButton active={tab === "training"} onClick={() => setTab("training")} icon={<Dumbbell size={18} />} label="Training plan" />
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-coach">
          <div className="coach-spark"><Sparkles size={16} /></div>
          <h3>Your AI coach</h3>
          <p>Small, consistent steps add up. You’re building a great week.</p>
          <button className="coach-link" onClick={() => setTab("training")}>View today's plan <ArrowRight size={14} /></button>
          <div className="coach-orb orb-one" /><div className="coach-orb orb-two" />
        </div>
        <button className="sidebar-link" onClick={() => setToast("Your meal data is automatically removed after 3 days.")}>
          <CircleHelp size={17} /> Help & privacy
        </button>
        <div className="sidebar-user">
          <div className="avatar">{avatarInitial(session.email)}</div>
          <div className="user-copy"><strong>{session.email.split("@")[0]}</strong><span>Your account</span></div>
          <button className="icon-button user-action" aria-label="Sign out" onClick={signOut}><LogOut size={16} /></button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="mobile-brand"><span className="brand-mark"><Activity size={19} /></span> form<span className="brand-light">&fuel</span></div>
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{tab === "overview" ? "Overview" : tab === "nutrition" ? "Nutrition" : "Training plan"}</strong></div>
          <div className="topbar-actions">
            <div className="today-pill"><span className="status-dot" /> {new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</div>
            <button className="icon-button notification-button" aria-label="Notifications" onClick={() => setToast("You're all caught up.")}><Bell size={18} /><i /></button>
            <button className="top-avatar" aria-label={`Sign out ${session.email}`} title={`Signed in as ${session.email} · click to sign out`} onClick={signOut}>
              {avatarInitial(session.email)}<i className="avatar-online" />
            </button>
          </div>
        </header>

        <div className="page-wrap">
          <div className="page-heading">
            <div>
              <div className="eyebrow">{tab === "training" ? "YOUR MOVEMENT PLAN" : tab === "nutrition" ? "YOUR DAILY INTAKE" : "MONDAY, LET'S GET AFTER IT"}</div>
              <h1>{tab === "training" ? "Move with purpose." : tab === "nutrition" ? "Eat for your goals." : "A good day starts here, Alex."}</h1>
              <p>{tab === "training" ? "A balanced plan that works with your nutrition goals." : tab === "nutrition" ? "Every meal is a small step toward your bigger picture." : "You’re showing up for yourself. Let’s keep the momentum going."}</p>
            </div>
            <div className="heading-actions">
              <button className="button button-outline" onClick={() => setShowGoals(true)}><Settings2 size={16} /> Edit goals</button>
              <button className="button button-dark" onClick={() => setShowMealForm(true)}><Plus size={17} /> Log a meal</button>
            </div>
          </div>

          <div className="overview-grid">
            <section className="primary-column">
              {tab === "training" ? (
                <TrainingPanel workoutDone={workoutDone} onStart={() => setWorkoutDone((done) => !done)} />
              ) : (
                <>
                  <section className="card calorie-card">
                    <div className="card-title-row">
                      <div><div className="section-kicker">DAILY ENERGY</div><h2>Calories</h2></div>
                      <span className="soft-badge"><Flame size={14} /> Today's fuel</span>
                    </div>
                    <div className="calorie-overview">
                      <div className="calorie-number"><strong>{totals.calories.toLocaleString()}</strong><span>kcal eaten</span></div>
                      <div className="calorie-rest"><span className="progress-ring"><svg viewBox="0 0 42 42"><circle cx="21" cy="21" r="17" /><circle className="ring-value" cx="21" cy="21" r="17" style={{ strokeDasharray: `${Math.min(totals.calories / goals.calories, 1) * 107} 107` }} /></svg><Check size={14} /></span><span><strong>{Math.abs(goals.calories - totals.calories).toLocaleString()}</strong><small>{totals.calories > goals.calories ? "kcal over" : "kcal left"}</small></span></div>
                    </div>
                    <div className="calorie-track"><span style={{ width: `${Math.min(totals.calories / goals.calories, 1) * 100}%` }} /></div>
                    <div className="track-caption"><span>0 kcal</span><span>Daily goal <strong>{goals.calories.toLocaleString()} kcal</strong></span></div>
                    <div className="calorie-footer"><span><span className="mini-dot eaten-dot" /> Eaten <strong>{totals.calories.toLocaleString()} kcal</strong></span><span><span className="mini-dot remaining-dot" /> {totals.calories > goals.calories ? "Over goal" : "Remaining"} <strong>{Math.abs(goals.calories - totals.calories).toLocaleString()} kcal</strong></span></div>
                  </section>

                  <section className="macro-section">
                    <div className="section-heading"><div><div className="section-kicker">THE BUILDING BLOCKS</div><h2>Macros at a glance</h2></div><button className="text-button" onClick={() => setTab("nutrition")}>Full breakdown <ArrowRight size={15} /></button></div>
                    <div className="macro-grid">
                      <MacroCard label="Protein" current={totals.protein} target={goals.protein} unit="g" color="green" icon={<span className="macro-icon protein-icon"><Dumbbell size={16} /></span>} />
                      <MacroCard label="Carbs" current={totals.carbs} target={goals.carbs} unit="g" color="orange" icon={<span className="macro-icon carb-icon"><Leaf size={17} /></span>} />
                      <MacroCard label="Healthy fats" current={totals.fat} target={goals.fat} unit="g" color="purple" icon={<span className="macro-icon fat-icon"><Heart size={16} /></span>} />
                    </div>
                  </section>

                  <section className="card meals-card">
                    <div className="section-heading meals-heading"><div><div className="section-kicker">FUEL YOUR DAY</div><h2>Today's meals <span className="count-pill">{meals.length}</span></h2></div><button className="text-button" onClick={() => setShowMealForm(true)}>Add meal <Plus size={15} /></button></div>
                    {meals.length ? <div className="meal-list">{meals.map((meal) => <MealRow key={meal.id} meal={meal} />)}</div> : <div className="empty-meals"><Salad size={23} /><span>No meals logged yet. Add your first meal to get started.</span></div>}
                    <div className="photo-prompt"><span className="photo-prompt-icon"><Camera size={17} /></span><span><strong>Snap a meal, know your macros.</strong><small>Upload a photo for an AI-powered nutrition estimate.</small></span><button onClick={() => fileInput.current?.click()} disabled={busy}><Upload size={15} /> {busy ? "Analyzing..." : "Upload photo"}</button></div>
                  </section>
                </>
              )}
            </section>

            <aside className="right-column">
              {tab !== "training" && (
                <section className="card balance-card">
                  <div className="section-kicker">TODAY'S BALANCE</div><h2>{totals.calories >= goals.calories * 0.8 ? "You're on track" : "Building momentum"}</h2>
                  <p className="balance-intro">A quick look at how today lines up with your goals.</p>
                  <BalanceRow label="Calories" current={totals.calories} target={goals.calories} unit="kcal" color="green" />
                  <BalanceRow label="Protein" current={totals.protein} target={goals.protein} unit="g" color="blue" />
                  <BalanceRow label="Carbs" current={totals.carbs} target={goals.carbs} unit="g" color="orange" />
                  <BalanceRow label="Healthy fats" current={totals.fat} target={goals.fat} unit="g" color="purple" />
                  <div className="balance-note"><Sparkles size={15} /><span>{coachMessage}</span></div>
                </section>
              )}
              <section className="card workout-card">
                <div className="workout-card-header"><span className="workout-icon"><Dumbbell size={18} /></span><span className="workout-label">TODAY'S MOVEMENT</span><button className="more-button" aria-label="View workout plan" onClick={() => setTab("training")}><ArrowRight size={17} /></button></div>
                <h2>Strength + a little sweat</h2><p>A full-body strength session, followed by a comfortable walk.</p>
                <div className="workout-details"><span><Clock3 size={15} /> 45 min</span><span><Activity size={15} /> Moderate</span></div>
                <div className="workout-plan-row"><span className="plan-dot strength-dot" /><span><strong>Full-body strength</strong><small>30 min · 5 exercises</small></span><span className="plan-duration">30 min</span></div>
                <div className="workout-plan-row"><span className="plan-dot cardio-dot" /><span><strong>Brisk walk</strong><small>Easy pace · conversational</small></span><span className="plan-duration">15 min</span></div>
                <button className={`button ${workoutDone ? "button-complete" : "button-dark"} workout-cta`} onClick={() => setWorkoutDone((done) => !done)}>{workoutDone ? <><Check size={16} /> Workout completed</> : <>Start today's workout <ArrowRight size={16} /></>}</button>
                <p className="recommendation-note">A common weekly guideline is 150 min of moderate cardio plus 2 strength days. Build up gradually; movement isn't a calorie-compensation tool.</p>
              </section>
              <div className="privacy-card"><span className="privacy-icon"><Clock3 size={16} /></span><span><strong>Your privacy, built in</strong><small>Meal logs and photos automatically expire after 3 days.</small></span></div>
            </aside>
          </div>
          <footer className="page-footer"><span>Be consistent, not perfect. You’ve got this.</span><button onClick={() => setShowGoals(true)}>Personalize your plan <ArrowRight size={14} /></button></footer>
        </div>
      </main>

      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="visually-hidden" onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) {
          if (file.size > 10 * 1024 * 1024) setToast("Please choose an image smaller than 10 MB.");
          else void analyzePhoto(file);
        }
      }} />
      {showMealForm && <MealModal onClose={() => setShowMealForm(false)} onSave={addManualMeal} />}
      {showGoals && <GoalsModal goals={goals} onClose={() => setShowGoals(false)} onSave={saveGoals} />}
      {toast && <div className="toast"><span className="toast-check"><Check size={14} /></span>{toast}<button aria-label="Dismiss notification" onClick={() => setToast("")}><X size={15} /></button></div>}
    </div>
  );
}

function NavButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return <button className={`nav-item ${active ? "active" : ""}`} onClick={onClick}>{icon}<span>{label}</span>{active && <span className="nav-active-mark" />}</button>;
}

function MacroCard({ label, current, target, unit, color, icon }: { label: string; current: number; target: number; unit: string; color: string; icon: ReactNode }) {
  const percent = Math.min(Math.round(current / target * 100), 100);
  const remaining = Math.max(target - current, 0);
  const over = Math.max(current - target, 0);
  return <div className="card macro-card">
    <div className="macro-card-top">{icon}<span className={`macro-percent ${color}-text`}>{percent}%</span></div>
    <div className="macro-label">{label}</div><div className="macro-amount"><strong>{current}</strong><span> / {target} {unit}</span></div>
    <div className={`macro-track ${color}-track`}><span style={{ width: `${percent}%` }} /></div>
    <div className="macro-remaining">{remaining ? <><strong>{remaining} {unit}</strong> to go</> : over ? <><strong>{over} {unit}</strong> over goal</> : <><Check size={13} /> Goal reached</>}</div>
  </div>;
}

function BalanceRow({ label, current, target, unit, color }: { label: string; current: number; target: number; unit: string; color: string }) {
  const percentage = Math.min(Math.round(current / target * 100), 100);
  const remaining = Math.max(target - current, 0);
  return <div className="balance-row">
    <div className="balance-label"><span>{label}</span><strong>{current}<small> / {target} {unit}</small></strong></div>
    <div className={`balance-track ${color}-balance`}><span style={{ width: `${percentage}%` }} /></div>
    <div className="balance-sub">{remaining ? `${remaining} ${unit} to goal` : "Daily goal reached"}</div>
  </div>;
}

function MealRow({ meal }: { meal: Meal }) {
  return <div className="meal-row">
    <div className="meal-thumb"><Salad size={19} /></div>
    <div className="meal-name"><strong>{meal.name}</strong><span><Clock3 size={12} /> {meal.time}{meal.isEstimate && <i className="estimate-badge">AI estimate</i>}</span></div>
    <div className="meal-macros"><strong>{meal.calories} <small>kcal</small></strong><span>P {meal.protein}g <i /> C {meal.carbs}g <i /> F {meal.fat}g</span></div>
    <button className="meal-more" aria-label={`View ${meal.name}`}><ArrowUpRight size={15} /></button>
  </div>;
}

function TrainingPanel({ workoutDone, onStart }: { workoutDone: boolean; onStart: () => void }) {
  return <section className="card training-detail-card">
    <div className="training-cover"><div className="training-cover-orb" /><div className="training-cover-label"><span>MONDAY'S SESSION</span><strong>Build strength.<br />Keep it simple.</strong></div><div className="training-cover-stamp"><Dumbbell size={22} /></div></div>
    <div className="training-body">
      <div className="training-session-title"><div><div className="section-kicker">FULL BODY · BEGINNER FRIENDLY</div><h2>Strength + a little sweat</h2></div><span className="soft-badge"><Clock3 size={14} /> 45 min</span></div>
      <p className="training-description">A balanced session to build strength, followed by easy cardio. Choose weights that let you finish each set with good form.</p>
      <div className="training-stat-row"><span><Activity size={16} /> Moderate intensity</span><span><Flame size={16} /> Move at your pace</span></div>
      <div className="exercise-list">
        <Exercise number="01" name="Goblet squat" detail="3 sets · 8–10 reps" icon={<Dumbbell size={17} />} />
        <Exercise number="02" name="Dumbbell chest press" detail="3 sets · 8–10 reps" icon={<Dumbbell size={17} />} />
        <Exercise number="03" name="Seated cable row" detail="3 sets · 10–12 reps" icon={<Dumbbell size={17} />} />
        <Exercise number="04" name="Romanian deadlift" detail="3 sets · 8–10 reps" icon={<Dumbbell size={17} />} />
        <Exercise number="05" name="Easy-paced walk" detail="15 minutes · conversational pace" icon={<Footprints size={17} />} />
      </div>
      <div className="training-footnote"><Heart size={15} /> Rest between sets and stop if something hurts. This is general fitness guidance, not medical advice.</div>
      <button className={`button ${workoutDone ? "button-complete" : "button-dark"} training-start`} onClick={onStart}>{workoutDone ? <><Check size={16} /> Completed for today</> : <>Mark workout complete <ArrowRight size={16} /></>}</button>
    </div>
  </section>;
}

function Exercise({ number, name, detail, icon }: { number: string; name: string; detail: string; icon: ReactNode }) {
  return <div className="exercise-row"><span className="exercise-number">{number}</span><span className="exercise-icon">{icon}</span><span className="exercise-text"><strong>{name}</strong><small>{detail}</small></span><Check className="exercise-check" size={17} /></div>;
}

function MealModal({ onClose, onSave }: { onClose: () => void; onSave: (meal: Omit<Meal, "id" | "time" | "expiresAt"> & { name: string }) => Promise<void> }) {
  const [form, setForm] = useState({ name: "", calories: "", protein: "", carbs: "", fat: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const values = [form.calories, form.protein, form.carbs, form.fat].map(Number);
    if (!form.name.trim() || values.some((value) => !Number.isFinite(value) || value < 0)) {
      setError("Enter a meal name and non-negative macro values."); return;
    }
    setSaving(true); setError("");
    try {
      await onSave({ name: form.name.trim(), calories: values[0], protein: values[1], carbs: values[2], fat: values[3] });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save your meal.");
    } finally { setSaving(false); }
  }
  return <Modal title="Log a meal" onClose={onClose}><p className="modal-intro">Add the nutrition details from your meal or food label.</p><form onSubmit={submit}>
    <label className="form-label">Meal name<input autoFocus placeholder="e.g. Salmon & roasted vegetables" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
    <label className="form-label">Calories <span className="input-unit">kcal</span><input type="number" min="0" required placeholder="0" value={form.calories} onChange={(event) => setForm({ ...form, calories: event.target.value })} /></label>
    <div className="form-macro-grid">
      {(["protein", "carbs", "fat"] as const).map((field) => <label className="form-label" key={field}>{field[0].toUpperCase() + field.slice(1)} <span className="input-unit">g</span><input type="number" min="0" required placeholder="0" value={form[field]} onChange={(event) => setForm({ ...form, [field]: event.target.value })} /></label>)}
    </div>
    <div className="retention-hint"><Clock3 size={14} /> Meal logs are automatically deleted after 3 days.</div>
    {error && <div className="form-error">{error}</div>}
    <div className="modal-actions"><button type="button" className="button button-outline" onClick={onClose}>Cancel</button><button type="submit" className="button button-dark" disabled={saving}>{saving ? "Saving..." : "Save meal"}</button></div>
  </form></Modal>;
}

function GoalsModal({ goals, onClose, onSave }: { goals: Goals; onClose: () => void; onSave: (goals: Goals) => Promise<void> }) {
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

function avatarInitial(email: string) {
  return email.trim().charAt(0).toUpperCase() || "U";
}

function AuthLoading() {
  return <main className="auth-screen auth-loading-screen">
    <div className="auth-loading"><span className="brand-mark"><Activity size={21} /></span><span>Checking your account...</span></div>
  </main>;
}

function AuthPage({ configured }: { configured: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signUp, setSignUp] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) {
      setError("Add your Supabase URL and publishable key to .env.local, then restart the app.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = signUp
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (signUp && !result.data.session) {
        setNotice("Account created. Check your email to confirm your address, then sign in.");
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Could not authenticate.");
    } finally { setBusy(false); }
  }
  return <main className="auth-screen">
    <a className="brand auth-brand" href="#" onClick={(event) => event.preventDefault()}>
      <span className="brand-mark"><Activity size={21} strokeWidth={2.8} /></span>
      <span>form<span className="brand-light">&fuel</span></span>
    </a>
    <section className="auth-card">
      <div className="auth-icon"><UserRound size={21} /></div>
      <div className="section-kicker">YOUR DAILY RESET</div>
      <h1>{signUp ? "Start with a little progress." : "Welcome back."}</h1>
      <p className="auth-intro">{signUp ? "Create an account to track meals, build healthy habits, and keep your plan in sync." : "Sign in to pick up where you left off."}</p>
      <form className="auth-form" onSubmit={submit}>
        <label className="form-label">Email address<input type="email" autoFocus required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
        <label className="form-label">Password<input type="password" minLength={6} required autoComplete={signUp ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" /></label>
        {error && <div className="form-error" role="alert">{error}</div>}
        {notice && <div className="auth-notice" role="status">{notice}</div>}
        {!configured && <div className="retention-hint"><CircleHelp size={14} /> Supabase isn’t configured yet. Add your project URL and publishable key to .env.local.</div>}
        <button type="submit" className="button button-dark auth-submit" disabled={busy}>{busy ? "Please wait..." : signUp ? "Create account" : "Sign in"} <ArrowRight size={15} /></button>
      </form>
      <div className="auth-switch">
        <span>{signUp ? "Already have an account?" : "New to Form & Fuel?"}</span>
        <button type="button" className="text-button" onClick={() => { setSignUp(!signUp); setError(""); setNotice(""); }}>{signUp ? "Sign in" : "Create account"}</button>
      </div>
      <div className="auth-retention"><Clock3 size={14} /> Your meal logs and photos are automatically deleted after 3 days.</div>
    </section>
    <p className="auth-footer">A little consistency goes a long way.</p>
  </main>;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) { if (event.key === "Escape") onClose(); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-header"><h2 id="modal-title">{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div>{children}</section></div>;
}

export default App;
