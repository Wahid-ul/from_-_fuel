import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import {
  Activity as ActivityIcon, ArrowRight, ArrowUpRight, Bell, Bike, BedDouble,
  Camera, Check, CircleHelp, Clock3, Dumbbell, Flame, Footprints, Heart, Home, Leaf, LogOut, Plus,
  Menu, Salad, Settings2, Sparkles, Upload, UserRound, X,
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
type ActivityMode = "gym" | "rest";
type ExperienceMode = "training" | "everyday";
type ActivityType = "walking" | "cycling" | "running" | "strength" | "yoga" | "chores" | "stairs" | "dancing" | "other";
type ActivityLog = {
  id: string;
  activityType: ActivityType;
  durationMinutes: number;
  caloriesBurned: number;
  workoutDetails?: WorkoutDetails;
  time: string;
  expiresAt: number;
};
type WorkoutExercise = {
  name: string;
  sets: number;
  reps: number;
  weightKg: number;
  durationMinutes: number;
};
type WorkoutDetails = { exercises: WorkoutExercise[] };
type WorkoutEstimate = { caloriesBurned: number; note: string };
type MealEstimate = Pick<Meal, "name" | "calories" | "protein" | "carbs" | "fat">;
type AnalyzedMealPhoto = MealEstimate & { photoPath: string };
type Tab = "overview" | "nutrition" | "training" | "profile";
type HealthProfile = {
  fullName: string;
  dateOfBirth: string;
  heightCm: number | null;
  weightKg: number | null;
  activityLevel: string;
  fitnessGoal: string;
};
type ProgressDay = {
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  activityCalories: number;
  weightKg: number | null;
};
type FeatureTourStep = { target: string; title: string; description: string };
type FeatureTourPosition = {
  top: number;
  left: number;
  arrowLeft: number;
  side: "above" | "below";
  spotlight: { top: number; left: number; width: number; height: number } | null;
};

const initialGoals: Goals = { calories: 2100, protein: 145, carbs: 220, fat: 65 };
const emptyHealthProfile: HealthProfile = {
  fullName: "",
  dateOfBirth: "",
  heightCm: null,
  weightKg: null,
  activityLevel: "",
  fitnessGoal: "",
};
function featureTourStepsFor(mode: ExperienceMode): FeatureTourStep[] {
  const movementStep: FeatureTourStep = mode === "training"
    ? {
      target: "tour-movement",
      title: "Log your strength workout",
      description: "Track each exercise, sets, reps, lifted weight, and time. The AI estimate is approximate; saving it offsets net calories, not macros.",
    }
    : {
      target: "tour-movement",
      title: "Track everyday movement",
      description: "Log walks, cycling, chores, and other activities. Duration and optional weight help estimate calories, which offset net calories only.",
    };

  return [
    {
      target: "tour-calories",
      title: "Understand your calorie balance",
      description: "Eaten calories come from meals. Activity estimates reduce net calories; the remaining amount compares net calories with your daily goal.",
    },
    {
      target: "tour-macros",
      title: "Your macros are food-based",
      description: "Protein, carbs, and fat progress comes from logged food. Exercise does not subtract from macro totals. Use Full breakdown for the Nutrition view.",
    },
    {
      target: "tour-photo",
      title: "Get calories and macros from a meal photo",
      description: "Use Log a meal for manual entry, or choose Upload photo for an estimate. A JPEG, PNG, or WebP under 10 MB fills in the meal name, calories, protein, carbs, and fat. Review or edit the approximate values, then save. The Overview photo shortcut saves its estimate directly.",
    },
    {
      target: "tour-meals",
      title: "See how saved meals add up",
      description: "Each saved meal contributes its calories and macros to today's totals. Meal logs and uploaded photos are automatically removed after 3 days.",
    },
    movementStep,
    ...(mode === "training" ? [{
      target: "tour-day-mode",
      title: "Choose a gym day or a rest day",
      description: "This switch changes the Training plan for today. Rest days are optional recovery; you do not need to compensate for food with exercise.",
    }] : []),
    {
      target: "tour-goals",
      title: "Personalize your targets",
      description: "Edit your daily calorie, protein, carb, and fat goals any time. Targets are guidance, not medical advice.",
    },
    {
      target: "tour-profile",
      title: "Update your profile and mode",
      description: "Open your profile from the user icon to update health details, review three-day progress, or change between Training and Everyday modes.",
    },
    {
      target: "tour-privacy",
      title: "Your logs are temporary",
      description: "Meals, activity records, workout details, and meal photos are set to expire after 3 days.",
    },
  ];
}
const activityOptions: Array<{ value: ActivityType; label: string; met: number }> = [
  { value: "walking", label: "Walking", met: 3.5 },
  { value: "cycling", label: "Cycling", met: 6.8 },
  { value: "running", label: "Running", met: 8.3 },
  { value: "strength", label: "Strength training", met: 5.0 },
  { value: "yoga", label: "Yoga or stretching", met: 2.5 },
  { value: "chores", label: "Household chores", met: 3.3 },
  { value: "stairs", label: "Taking the stairs", met: 5.0 },
  { value: "dancing", label: "Dancing", met: 5.5 },
  { value: "other", label: "Other light activity", met: 3.0 },
];
const sampleMeals: Meal[] = [
  { id: "sample-1", name: "Greek yogurt & berries", time: "8:15 AM", calories: 320, protein: 24, carbs: 38, fat: 8, expiresAt: Date.now() + 86400000 },
  { id: "sample-2", name: "Chicken quinoa bowl", time: "12:40 PM", calories: 540, protein: 42, carbs: 58, fat: 16, expiresAt: Date.now() + 86400000 },
  { id: "sample-3", name: "Protein shake", time: "3:20 PM", calories: 180, protein: 30, carbs: 8, fat: 3, expiresAt: Date.now() + 86400000 },
];
const expiration = 3 * 24 * 60 * 60 * 1000;

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function recentDateKeys(): string[] {
  return Array.from({ length: 3 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (2 - index));
    return dateKey(date);
  });
}

function emptyProgressDay(date: string): ProgressDay {
  return { date, calories: 0, protein: 0, carbs: 0, fat: 0, activityCalories: 0, weightKg: null };
}

function readStored<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) as T : fallback;
  } catch {
    return fallback;
  }
}

async function functionErrorMessage(error: unknown, fallback = "Could not analyze this photo."): Promise<string> {
  if (error && typeof error === "object" && "context" in error && error.context instanceof Response) {
    const body: unknown = await error.context.clone().json().catch(() => null);
    if (body && typeof body === "object" && "error" in body && typeof body.error === "string") {
      return body.error;
    }
    if (body && typeof body === "object" && "message" in body && typeof body.message === "string") {
      return body.message;
    }
  }
  return error instanceof Error ? error.message : fallback;
}

function App() {
  const [tab, setTab] = useState<Tab>("overview");
  const [meals, setMeals] = useState<Meal[]>(() => readStored("formfuel-meals", sampleMeals).filter((meal) => meal.expiresAt > Date.now()));
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [goals, setGoals] = useState<Goals>(() => readStored("formfuel-goals", initialGoals));
  const [showMealForm, setShowMealForm] = useState(false);
  const [showActivityForm, setShowActivityForm] = useState(false);
  const [showWorkoutForm, setShowWorkoutForm] = useState(false);
  const [activityFormType, setActivityFormType] = useState<ActivityType>("walking");
  const [showGoals, setShowGoals] = useState(false);
  const [showLifestyleChooser, setShowLifestyleChooser] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [session, setSession] = useState<{ email: string; userId: string; userName: string } | null>(null);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  const [profileLoading, setProfileLoading] = useState(Boolean(supabase));
  const [userName, setUserName] = useState("");
  const [activityMode, setActivityMode] = useState<ActivityMode>("gym");
  const [experienceMode, setExperienceMode] = useState<ExperienceMode>("training");
  const [healthProfile, setHealthProfile] = useState<HealthProfile>(emptyHealthProfile);
  const [progressDays, setProgressDays] = useState<ProgressDay[]>(() => recentDateKeys().map(emptyProgressDay));
  const [progressLoading, setProgressLoading] = useState(false);
  const [progressError, setProgressError] = useState("");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [workoutDone, setWorkoutDone] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const mobileWorkspaceRef = useRef<HTMLElement>(null);

  const demoMode = !supabase;
  const localOnly = !session;
  const totals = useMemo(() => meals.reduce((sum, meal) => ({
    calories: sum.calories + meal.calories,
    protein: sum.protein + meal.protein,
    carbs: sum.carbs + meal.carbs,
    fat: sum.fat + meal.fat,
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 }), [meals]);
  const activityTotals = useMemo(() => activities.reduce((sum, activity) => ({
    calories: sum.calories + activity.caloriesBurned,
    minutes: sum.minutes + activity.durationMinutes,
  }), { calories: 0, minutes: 0 }), [activities]);
  const netCalories = totals.calories - activityTotals.calories;
  const caloriesRemaining = goals.calories - netCalories;

  const coachMessage = netCalories >= goals.calories
    ? "You've reached your net calorie target. Keep your planned movement comfortable—exercise doesn't need to compensate for food."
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
      setSession(data.session?.user.email ? {
        email: data.session.user.email,
        userId: data.session.user.id,
        userName: data.session.user.user_metadata?.username || data.session.user.email.split("@")[0],
      } : null);
      setUserName(data.session?.user.user_metadata?.username || data.session?.user.email?.split("@")[0] || "");
      setProfileLoading(Boolean(data.session?.user.email));
      setAuthLoading(false);
    }).catch((sessionError: unknown) => {
      if (!active) return;
      setToast(sessionError instanceof Error ? sessionError.message : "Could not check your account session.");
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession?.user.email ? {
        email: currentSession.user.email,
        userId: currentSession.user.id,
        userName: currentSession.user.user_metadata?.username || currentSession.user.email.split("@")[0],
      } : null);
      setUserName(currentSession?.user.user_metadata?.username || currentSession?.user.email?.split("@")[0] || "");
      setProfileLoading(Boolean(currentSession?.user.email));
      setAuthLoading(false);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!session) {
      setShowLifestyleChooser(false);
      setTourStep(null);
      return;
    }
    let tourCompleted = false;
    let pendingMode: string | null = null;
    try {
      tourCompleted = localStorage.getItem(`formfuel-tour-complete:${session.userId}`) === "true";
      pendingMode = localStorage.getItem(`formfuel-onboarding-mode:${session.userId}`);
    } catch {
      setToast("This browser could not read the onboarding preference. Setup will be shown.");
    }
    if (tourCompleted) {
      setShowLifestyleChooser(false);
      setTourStep(null);
    } else if (pendingMode === "training" || pendingMode === "everyday") {
      setShowLifestyleChooser(false);
      setTab("overview");
      setTourStep(0);
    } else {
      setShowLifestyleChooser(true);
      setTourStep(null);
    }
  }, [session]);
  useEffect(() => {
    if (!supabase) {
      setProfileLoading(false);
      return;
    }
    if (!session) {
      setMeals(readStored("formfuel-meals", sampleMeals).filter((meal) => meal.expiresAt > Date.now()));
      setActivities([]);
      setGoals(readStored("formfuel-goals", initialGoals));
      setHealthProfile(emptyHealthProfile);
      setProfileLoading(false);
      return;
    }
    let active = true;
    setProfileLoading(true);
    async function loadAccountData() {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const [mealResult, activityResult, profileResult] = await Promise.all([
        supabase!.from("meal_logs").select("id,name,calories,protein,carbs,fat,photo_path,created_at")
          .gte("created_at", startOfDay.toISOString()).order("created_at", { ascending: true }),
        supabase!.from("activity_logs").select("id,activity_type,duration_minutes,calories_burned,workout_details,created_at")
          .gte("created_at", startOfDay.toISOString()).order("created_at", { ascending: true }),
        supabase!.from("profiles").select("username,full_name,date_of_birth,height_cm,weight_kg,activity_level,fitness_goal,activity_mode,experience_mode,calories,protein,carbs,fat")
          .eq("id", session!.userId).maybeSingle(),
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
      if (activityResult.error) setToast(`Could not load today's activities: ${activityResult.error.message}`);
      else {
        const loadedActivities: ActivityLog[] = (activityResult.data ?? []).map((activity) => ({
          id: activity.id,
          activityType: activity.activity_type as ActivityType,
          durationMinutes: activity.duration_minutes,
          caloriesBurned: activity.calories_burned,
          workoutDetails: activity.workout_details ?? undefined,
          time: new Date(activity.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
          expiresAt: new Date(activity.created_at).getTime() + expiration,
        }));
        setActivities(loadedActivities);
        setWorkoutDone(loadedActivities.some((activity) => Boolean(activity.workoutDetails)));
      }
      if (profileResult.error) setToast(`Could not load your profile: ${profileResult.error.message}`);
      else if (profileResult.data) {
        setGoals({
          calories: profileResult.data.calories,
          protein: profileResult.data.protein,
          carbs: profileResult.data.carbs,
          fat: profileResult.data.fat,
        });
        setUserName(profileResult.data.username || session!.userName);
        setActivityMode(profileResult.data.activity_mode === "rest" ? "rest" : "gym");
        setExperienceMode(profileResult.data.experience_mode === "everyday" ? "everyday" : "training");
        setHealthProfile({
          fullName: profileResult.data.full_name ?? "",
          dateOfBirth: profileResult.data.date_of_birth ?? "",
          heightCm: profileResult.data.height_cm === null ? null : Number(profileResult.data.height_cm),
          weightKg: profileResult.data.weight_kg === null ? null : Number(profileResult.data.weight_kg),
          activityLevel: profileResult.data.activity_level ?? "",
          fitnessGoal: profileResult.data.fitness_goal ?? "",
        });
      }
      else {
        const { error } = await supabase!.from("profiles").upsert(
          { id: session!.userId, username: session!.userName, activity_mode: "gym", experience_mode: "training" },
          { onConflict: "id", ignoreDuplicates: true },
        );
        if (error) setToast(`Could not create your profile: ${error.message}`);
        else {
          setGoals(initialGoals);
          setUserName(session!.userName);
          setExperienceMode("training");
          setHealthProfile(emptyHealthProfile);
        }
      }
    }
    void loadAccountData()
      .catch((loadError: unknown) => {
        if (active) setToast(loadError instanceof Error ? `Could not load your dashboard: ${loadError.message}` : "Could not load your dashboard.");
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });
    return () => { active = false; };
  }, [session]);
  useEffect(() => {
    if (tab !== "profile" || !session || !supabase) return;
    let active = true;
    const dates = recentDateKeys();
    const rangeStart = new Date(`${dates[0]}T00:00:00`);
    setProgressLoading(true);
    setProgressError("");

    async function loadProgress() {
      const [mealResult, activityResult, weightResult] = await Promise.all([
        supabase!.from("meal_logs").select("created_at,calories,protein,carbs,fat")
          .gte("created_at", rangeStart.toISOString()).gt("expires_at", new Date().toISOString())
          .order("created_at", { ascending: true }),
        supabase!.from("activity_logs").select("created_at,calories_burned")
          .gte("created_at", rangeStart.toISOString()).gt("expires_at", new Date().toISOString())
          .order("created_at", { ascending: true }),
        supabase!.from("weight_checkins").select("checkin_date,weight_kg")
          .gte("checkin_date", dates[0]).gt("expires_at", new Date().toISOString())
          .order("checkin_date", { ascending: true }),
      ]);
      if (mealResult.error) throw new Error(`Could not load nutrition progress: ${mealResult.error.message}`);
      if (activityResult.error) throw new Error(`Could not load activity progress: ${activityResult.error.message}`);
      if (weightResult.error) throw new Error(`Could not load weight progress: ${weightResult.error.message}`);

      const days = new Map(dates.map((date) => [date, emptyProgressDay(date)]));
      for (const meal of mealResult.data ?? []) {
        const day = days.get(dateKey(new Date(meal.created_at)));
        if (!day) continue;
        day.calories += meal.calories;
        day.protein += Number(meal.protein);
        day.carbs += Number(meal.carbs);
        day.fat += Number(meal.fat);
      }
      for (const activity of activityResult.data ?? []) {
        const day = days.get(dateKey(new Date(activity.created_at)));
        if (day) day.activityCalories += activity.calories_burned;
      }
      for (const checkin of weightResult.data ?? []) {
        const day = days.get(checkin.checkin_date);
        if (day) day.weightKg = Number(checkin.weight_kg);
      }
      if (active) setProgressDays(dates.map((date) => days.get(date)!));
    }

    void loadProgress()
      .catch((progressLoadError: unknown) => {
        if (active) setProgressError(progressLoadError instanceof Error ? progressLoadError.message : "Could not load three-day progress.");
      })
      .finally(() => {
        if (active) setProgressLoading(false);
      });
    return () => { active = false; };
  }, [tab, session?.userId]);
  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3800);
    return () => window.clearTimeout(timeout);
  }, [toast]);
  useEffect(() => {
    if (!mobileNavOpen) return;
    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !mobileWorkspaceRef.current?.contains(event.target)) {
        setMobileNavOpen(false);
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileNavOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileNavOpen]);
  useEffect(() => {
    const cleanupExpiredMeals = window.setInterval(() => {
      setMeals((previous) => previous.filter((meal) => meal.expiresAt > Date.now()));
      setActivities((previous) => previous.filter((activity) => activity.expiresAt > Date.now()));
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
        carbs: newMeal.carbs, fat: newMeal.fat, photo_path: newMeal.photoPath ?? null,
      }).select("id").single();
      if (error) throw error;
      newMeal.id = data.id;
    }
    setMeals((previous) => [...previous, newMeal]);
    setToast("Meal added to today's nutrition.");
  }

  async function uploadAndAnalyzePhoto(file: File): Promise<AnalyzedMealPhoto> {
    if (!supabase || !session) throw new Error("Sign in to analyze meal photos.");

    const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const photoPath = `${session.userId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from("meal-photos").upload(photoPath, file, {
      contentType: file.type, upsert: false, cacheControl: "0",
    });
    if (uploadError) throw uploadError;

    try {
      const { data, error } = await supabase.functions.invoke("analyze-meal", {
        body: { imagePath: photoPath },
      });
      if (error) throw new Error(await functionErrorMessage(error));
      const estimate = data as MealEstimate;
      return { ...estimate, photoPath };
    } catch (error) {
      const { error: cleanupError } = await supabase.storage.from("meal-photos").remove([photoPath]);
      if (cleanupError) console.error("Could not remove failed meal photo upload:", cleanupError.message);
      throw error;
    }
  }

  async function discardMealPhoto(photoPath: string) {
    if (!supabase) return;
    const { error } = await supabase.storage.from("meal-photos").remove([photoPath]);
    if (error) {
      console.error("Could not remove unused meal photo:", error.message);
      setToast(`Could not remove an unused photo: ${error.message}`);
    }
  }

  async function analyzePhoto(file: File) {
    if (!supabase || !session) {
      setToast(demoMode
        ? "Photo analysis needs Supabase setup. Add a meal manually in demo mode."
        : "Sign in to analyze and save meal photos.");
      return;
    }
    setBusy(true);
    let photoPathToClean: string | null = null;
    try {
      const analyzedPhoto = await uploadAndAnalyzePhoto(file);
      photoPathToClean = analyzedPhoto.photoPath;
      const now = Date.now();
      const { data: savedMeal, error: saveError } = await supabase.from("meal_logs").insert({
        name: analyzedPhoto.name, calories: analyzedPhoto.calories, protein: analyzedPhoto.protein,
        carbs: analyzedPhoto.carbs, fat: analyzedPhoto.fat, photo_path: analyzedPhoto.photoPath,
      }).select("id").single();
      if (saveError) throw saveError;
      setMeals((previous) => [...previous, {
        ...analyzedPhoto, id: savedMeal.id, time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
        isEstimate: true, expiresAt: now + expiration,
      }]);
      setToast("Meal photo analyzed and macros added.");
    } catch (error) {
      if (photoPathToClean) await discardMealPhoto(photoPathToClean);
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
        { id: session.userId, username: userName, activity_mode: activityMode, experience_mode: experienceMode, ...newGoals },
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

  async function changeActivityMode(mode: ActivityMode) {
    if (mode === activityMode) return;
    if (supabase && session) {
      const { error } = await supabase.from("profiles").upsert(
        { id: session.userId, username: userName, activity_mode: mode, experience_mode: experienceMode, ...goals },
        { onConflict: "id" },
      );
      if (error) {
        setToast(`Could not save your day mode: ${error.message}`);
        return;
      }
    }
    setActivityMode(mode);
    setWorkoutDone(false);
  }

  async function changeExperienceMode(mode: ExperienceMode): Promise<boolean> {
    if (mode === experienceMode) return true;
    if (supabase && session) {
      const { error } = await supabase.from("profiles").upsert(
        { id: session.userId, username: userName, activity_mode: activityMode, experience_mode: mode, ...goals },
        { onConflict: "id" },
      );
      if (error) {
        setToast(`Could not save dashboard mode: ${error.message}`);
        return false;
      }
    }
    setExperienceMode(mode);
    if (tab !== "profile") setTab("overview");
    setWorkoutDone(false);
    return true;
  }

  async function saveHealthProfile(profile: HealthProfile): Promise<boolean> {
    if (!supabase || !session) return false;
    const { error } = await supabase.from("profiles").update({
      full_name: profile.fullName.trim() || null,
      date_of_birth: profile.dateOfBirth || null,
      height_cm: profile.heightCm,
      weight_kg: profile.weightKg,
      activity_level: profile.activityLevel || null,
      fitness_goal: profile.fitnessGoal || null,
    }).eq("id", session.userId);
    if (error) {
      setToast(`Could not save your health profile: ${error.message}`);
      return false;
    }
    setHealthProfile({ ...profile, fullName: profile.fullName.trim() });
    setToast("Health profile saved. Nutrition targets remain unchanged.");
    return true;
  }

  async function saveWeightCheckin(weight: number): Promise<boolean> {
    if (!supabase || !session) return false;
    if (!Number.isFinite(weight) || weight < 20 || weight > 300) {
      setToast("Weight must be between 20 and 300 kg.");
      return false;
    }
    const checkinDate = dateKey(new Date());
    const { error } = await supabase.rpc("save_weight_checkin", {
      p_weight_kg: Math.round(weight * 10) / 10,
      p_checkin_date: checkinDate,
    });
    if (error) {
      setToast(`Could not save your weight check-in: ${error.message}`);
      return false;
    }
    const roundedWeight = Math.round(weight * 10) / 10;
    setHealthProfile((profile) => ({ ...profile, weightKg: roundedWeight }));
    setProgressDays((previous) => previous.map((day) => day.date === checkinDate
      ? { ...day, weightKg: roundedWeight }
      : day));
    setToast("Today's weight check-in saved.");
    return true;
  }

  async function addActivity(activity: Omit<ActivityLog, "id" | "time" | "expiresAt">) {
    const now = Date.now();
    const activityLog: ActivityLog = {
      ...activity,
      id: crypto.randomUUID(),
      time: new Date(now).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
      expiresAt: now + expiration,
    };
    if (supabase && session) {
      const { data, error } = await supabase.from("activity_logs").insert({
        activity_type: activity.activityType,
        duration_minutes: activity.durationMinutes,
        calories_burned: activity.caloriesBurned,
        workout_details: activity.workoutDetails ?? null,
      }).select("id").single();
      if (error) throw error;
      activityLog.id = data.id;
    }
    setActivities((previous) => [...previous, activityLog]);
    setShowActivityForm(false);
    setToast(activity.workoutDetails
      ? `Workout tracked. About ${activity.caloriesBurned} activity kcal estimated.`
      : "Activity added to today's movement.");
  }

  async function estimateWorkout(exercises: WorkoutExercise[], bodyWeightKg?: number): Promise<WorkoutEstimate> {
    if (!supabase || !session) throw new Error("Sign in to estimate and save a workout.");
    const { data, error } = await supabase.functions.invoke("estimate-workout", {
      body: { exercises, bodyWeightKg },
    });
    if (error) {
      throw new Error(await functionErrorMessage(error, "Could not estimate this workout."));
    }
    if (
      !data ||
      typeof data.caloriesBurned !== "number" ||
      !Number.isInteger(data.caloriesBurned) ||
      data.caloriesBurned < 0 ||
      data.caloriesBurned > 1500 ||
      typeof data.note !== "string"
    ) {
      throw new Error("The workout estimate returned invalid values. Please try again.");
    }

    return { caloriesBurned: data.caloriesBurned, note: data.note };
  }

  async function saveWorkout(exercises: WorkoutExercise[], estimate: WorkoutEstimate) {
    const durationMinutes = exercises.reduce((sum, exercise) => sum + exercise.durationMinutes, 0);
    await addActivity({
      activityType: "strength",
      durationMinutes,
      caloriesBurned: estimate.caloriesBurned,
      workoutDetails: { exercises },
    });
    setWorkoutDone(true);
  }

  function openActivityForm(defaultType: ActivityType = "walking") {
    setActivityFormType(defaultType);
    setShowActivityForm(true);
  }

  function finishTour() {
    if (session) {
      try {
        localStorage.setItem(`formfuel-tour-complete:${session.userId}`, "true");
        localStorage.removeItem(`formfuel-onboarding-mode:${session.userId}`);
      } catch {
        setToast("The guide closed, but this browser could not save that you completed it.");
      }
    }
    setTourStep(null);
  }

  async function startOnboarding(mode: ExperienceMode): Promise<boolean> {
    const saved = await changeExperienceMode(mode);
    if (!saved) return false;
    if (session) {
      try {
        localStorage.setItem(`formfuel-onboarding-mode:${session.userId}`, mode);
      } catch {
        setToast("Your lifestyle was saved, but this browser could not save the guide progress.");
      }
    }
    setTab("overview");
    setShowLifestyleChooser(false);
    setTourStep(0);
    return true;
  }

  if (authLoading) return <AuthLoading />;
  if (!session) return <AuthPage configured={Boolean(supabase)} />;
  if (profileLoading) return <AuthLoading message="Preparing your dashboard..." />;
  if (showLifestyleChooser) return <LifestyleChooser userName={userName} onContinue={startOnboarding} />;

  return (
    <div className={`app-shell mode-${experienceMode}`}>
      <aside className="sidebar">
        <Brand />
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          <NavButton active={tab === "overview"} onClick={() => setTab("overview")} icon={<Home size={18} />} label="Overview" />
          <NavButton active={tab === "nutrition"} onClick={() => setTab("nutrition")} icon={<Salad size={18} />} label="Nutrition" />
          <NavButton active={tab === "training"} onClick={() => setTab("training")} icon={experienceMode === "training" ? <Dumbbell size={18} /> : <Footprints size={18} />} label={experienceMode === "training" ? "Training plan" : "Everyday movement"} />
          <NavButton active={tab === "profile"} onClick={() => setTab("profile")} icon={<UserRound size={18} />} label="Profile & progress" />
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-coach">
          <div className="coach-spark"><Sparkles size={16} /></div>
          <h3>{experienceMode === "training" ? "Your training coach" : "Everyday activity"}</h3>
          <p>{experienceMode === "training" ? (activityMode === "gym" ? "Fuel your training and keep your nutrition goals in focus." : "Recovery is part of training. Keep your nutrition steady.") : "Log walks, cycling, chores, and other movement to estimate daily calories used."}</p>
          <button className="coach-link" onClick={() => setTab("training")}>{experienceMode === "training" ? (activityMode === "gym" ? "View today's plan" : "View recovery plan") : "View everyday movement"} <ArrowRight size={14} /></button>
          <div className="coach-orb orb-one" /><div className="coach-orb orb-two" />
        </div>
        <button className="sidebar-link" onClick={() => setToast("Your meal and activity data is automatically removed after 3 days.")}>
          <CircleHelp size={17} /> Help & privacy
        </button>
        <div className="sidebar-user">
          <div className="avatar">{avatarInitial(userName)}</div>
          <div className="user-copy"><strong>{userName}</strong><span>Your account</span></div>
          <button className="icon-button user-action" aria-label="Sign out" onClick={signOut}><LogOut size={16} /></button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="mobile-brand-wrap"><Brand mobile /></div>
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{tab === "overview" ? "Overview" : tab === "nutrition" ? "Nutrition" : tab === "profile" ? "Profile & progress" : experienceMode === "training" ? "Training plan" : "Everyday movement"}</strong></div>
          <div className="topbar-actions">
            <div className="today-pill"><span className="status-dot" /> {new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</div>
            <button className="icon-button notification-button" aria-label="Notifications" onClick={() => setToast("You're all caught up.")}><Bell size={18} /><i /></button>
            <button className="top-avatar" aria-label="Open profile and progress" title="Profile and progress" data-tour="tour-profile" onClick={() => setTab("profile")}>
              {avatarInitial(userName)}<i className="avatar-online" />
            </button>
          </div>
        </header>

        <nav className="mobile-workspace-nav" aria-label="Workspace navigation" ref={mobileWorkspaceRef}>
          <div className="mobile-workspace-bar">
            <span className="mobile-workspace-label">Workspace</span>
            <button
              type="button"
              className="mobile-workspace-toggle"
              aria-label={mobileNavOpen ? "Close workspace navigation" : "Open workspace navigation"}
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-workspace-items"
              onClick={() => setMobileNavOpen((open) => !open)}
            >
              {mobileNavOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
          <div id="mobile-workspace-items" className="mobile-workspace-items" hidden={!mobileNavOpen}>
            <NavButton active={tab === "overview"} onClick={() => { setTab("overview"); setMobileNavOpen(false); }} icon={<Home size={17} />} label="Overview" />
            <NavButton active={tab === "nutrition"} onClick={() => { setTab("nutrition"); setMobileNavOpen(false); }} icon={<Salad size={17} />} label="Nutrition" />
            <NavButton active={tab === "training"} onClick={() => { setTab("training"); setMobileNavOpen(false); }} icon={experienceMode === "training" ? <Dumbbell size={17} /> : <Footprints size={17} />} label={experienceMode === "training" ? "Training plan" : "Everyday movement"} />
            <NavButton active={tab === "profile"} onClick={() => { setTab("profile"); setMobileNavOpen(false); }} icon={<UserRound size={17} />} label="Profile & progress" />
          </div>
        </nav>

        <div className="page-wrap">
          {tab === "profile" ? <ProfilePage
            email={session.email}
            profile={healthProfile}
            progressDays={progressDays}
            progressLoading={progressLoading}
            progressError={progressError}
            experienceMode={experienceMode}
            goals={goals}
            onSaveProfile={saveHealthProfile}
            onSaveWeight={saveWeightCheckin}
            onChangeMode={changeExperienceMode}
            onSignOut={signOut}
          /> : <>
          <div className="page-heading">
            <div>
              <div className="eyebrow">{tab === "training" ? experienceMode === "training" ? (activityMode === "gym" ? "YOUR GYM-DAY PLAN" : "YOUR REST-DAY PLAN") : "MOVEMENT THAT FITS YOUR DAY" : tab === "nutrition" ? "YOUR DAILY INTAKE" : experienceMode === "training" ? "YOUR DAILY NUTRITION" : "FOOD INTAKE & DAILY MOVEMENT"}</div>
              <h1>{tab === "training" ? experienceMode === "training" ? (activityMode === "gym" ? "Move with purpose." : "Recover with intention.") : "Make movement your own." : tab === "nutrition" ? "Eat for your goals." : `A good day starts here, ${userName}.`}</h1>
              <p>{tab === "training" ? experienceMode === "training" ? (activityMode === "gym" ? "A balanced training plan alongside your daily nutrition." : "Keep your nutrition steady and give your body room to recover.") : "Track everyday activities and see an estimate of calories used—no gym plan required." : tab === "nutrition" ? "Every meal is a small step toward your bigger picture." : "Track meals, calories, macros, and your movement in one place."}</p>
            </div>
            <div className="heading-actions">
              {experienceMode === "training" && <div className="activity-mode-switch" data-tour="tour-day-mode" role="group" aria-label="Choose today's activity mode">
                <button className={activityMode === "gym" ? "selected" : ""} aria-pressed={activityMode === "gym"} onClick={() => void changeActivityMode("gym")}><Dumbbell size={14} /> Gym day</button>
                <button className={activityMode === "rest" ? "selected" : ""} aria-pressed={activityMode === "rest"} onClick={() => void changeActivityMode("rest")}><BedDouble size={14} /> Rest day</button>
              </div>}
              <button className="button button-outline" data-tour="tour-goals" onClick={() => setShowGoals(true)}><Settings2 size={16} /> Edit goals</button>
              {experienceMode === "everyday" && <button className="button button-outline" onClick={() => openActivityForm()}><Plus size={16} /> Log activity</button>}
              <button className="button button-dark" data-tour="tour-log-meal" onClick={() => setShowMealForm(true)}><Plus size={17} /> Log a meal</button>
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
                    onStart={() => activityMode === "gym" ? setShowWorkoutForm(true) : setWorkoutDone((done) => !done)}
                  />
                  : <EverydayMovementPanel activities={activities} totals={activityTotals} onAdd={() => openActivityForm()} />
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
                    <div className="section-heading"><div><div className="section-kicker">THE BUILDING BLOCKS</div><h2>Macros at a glance</h2></div><button className="text-button" data-tour="tour-full-breakdown" onClick={() => setTab("nutrition")}>Full breakdown <ArrowRight size={15} /></button></div>
                    <div className="macro-grid">
                      <MacroCard label="Protein" current={totals.protein} target={goals.protein} unit="g" color="green" icon={<span className="macro-icon protein-icon"><Dumbbell size={16} /></span>} />
                      <MacroCard label="Carbs" current={totals.carbs} target={goals.carbs} unit="g" color="orange" icon={<span className="macro-icon carb-icon"><Leaf size={17} /></span>} />
                      <MacroCard label="Healthy fats" current={totals.fat} target={goals.fat} unit="g" color="purple" icon={<span className="macro-icon fat-icon"><Heart size={16} /></span>} />
                    </div>
                  </section>

                  <section className="card meals-card" data-tour="tour-meals">
                    <div className="section-heading meals-heading"><div><div className="section-kicker">FUEL YOUR DAY</div><h2>Today's meals <span className="count-pill">{meals.length}</span></h2></div><button className="text-button" onClick={() => setShowMealForm(true)}>Add meal <Plus size={15} /></button></div>
                    {meals.length ? <div className="meal-list">{meals.map((meal) => <MealRow key={meal.id} meal={meal} />)}</div> : <div className="empty-meals"><Salad size={23} /><span>No meals logged yet. Add your first meal to get started.</span></div>}
                    <div className="photo-prompt" data-tour="tour-photo"><span className="photo-prompt-icon"><Camera size={17} /></span><span><strong>Snap a meal, know your macros.</strong><small>Upload a photo for an AI-powered nutrition estimate.</small></span><button onClick={() => fileInput.current?.click()} disabled={busy}><Upload size={15} /> {busy ? "Analyzing..." : "Upload photo"}</button></div>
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
                onLogMeal={() => setShowMealForm(true)}
              />
              {experienceMode === "training" ? <section className="card workout-card" data-tour="tour-movement">
                <div className="workout-card-header"><span className="workout-icon">{activityMode === "gym" ? <Dumbbell size={18} /> : <BedDouble size={18} />}</span><span className="workout-label">{activityMode === "gym" ? "GYM-DAY MOVEMENT" : "REST-DAY RECOVERY"}</span><button className="more-button" aria-label="View today's plan" onClick={() => setTab("training")}><ArrowRight size={17} /></button></div>
                <h2>{activityMode === "gym" ? "Strength + a little sweat" : "Recovery is part of the plan"}</h2>
                <p>{activityMode === "gym" ? "A full-body strength session and an easy walk. Adjust the pace to how you feel." : "No workout required today. Rest, or choose gentle movement if it feels good."}</p>
                {activityMode === "gym" ? <>
                  <div className="workout-details"><span><Clock3 size={15} /> 45 min</span><span><ActivityIcon size={15} /> Moderate</span></div>
                  <div className="workout-plan-row"><span className="plan-dot strength-dot" /><span><strong>Full-body strength</strong><small>30 min · 4 exercises</small></span><span className="plan-duration">30 min</span></div>
                  <div className="workout-plan-row"><span className="plan-dot cardio-dot" /><span><strong>Optional easy walk</strong><small>Comfortable, conversational pace</small></span><span className="plan-duration">15 min</span></div>
                  <button className={`button ${workoutDone ? "button-complete" : "button-dark"} workout-cta`} onClick={() => setShowWorkoutForm(true)}>{workoutDone ? <><Check size={16} /> Track another workout</> : <>Track today's workout <ArrowRight size={16} /></>}</button>
                  <p className="recommendation-note">Build toward weekly activity guidelines gradually. Exercise is not a way to compensate for food.</p>
                </> : <>
                  <div className="workout-details"><span><Heart size={15} /> Recovery</span><span><ActivityIcon size={15} /> Optional gentle movement</span></div>
                  <div className="workout-plan-row"><span className="plan-dot cardio-dot" /><span><strong>Easy walk or mobility</strong><small>Only if it feels comfortable</small></span><span className="plan-duration">Optional</span></div>
                  <div className="workout-plan-row"><span className="plan-dot strength-dot" /><span><strong>Fuel, hydrate, rest</strong><small>Keep your usual nutrition goals</small></span><span className="plan-duration">Today</span></div>
                  <button className={`button ${workoutDone ? "button-complete" : "button-outline"} workout-cta`} onClick={() => setWorkoutDone((done) => !done)}>{workoutDone ? <><Check size={16} /> Recovery checked in</> : <>Mark recovery day <Check size={16} /></>}</button>
                  <p className="recommendation-note">Rest days are a normal part of training. You don't need to earn or burn your food.</p>
                </>}
              </section> : <EverydayActivityCard activities={activities} totals={activityTotals} onAdd={() => openActivityForm()} />}
              <div className="privacy-card" data-tour="tour-privacy"><span className="privacy-icon"><Clock3 size={16} /></span><span><strong>Your privacy, built in</strong><small>Meal and activity logs, photos, and workout details expire after 3 days.</small></span></div>
            </aside>
          </div>
          <footer className="page-footer"><span>Be consistent, not perfect. You’ve got this.</span><button onClick={() => setShowGoals(true)}>Personalize your plan <ArrowRight size={14} /></button></footer>
          </>}
        </div>
      </main>

      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="visually-hidden" onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) {
          if (file.size > 10 * 1024 * 1024) setToast("Please choose an image smaller than 10 MB.");
          else void analyzePhoto(file);
        }
      }} />
      {showMealForm && <MealModal
        onClose={() => setShowMealForm(false)}
        onSave={addManualMeal}
        onAnalyzePhoto={uploadAndAnalyzePhoto}
        onDiscardPhoto={discardMealPhoto}
      />}
      {showWorkoutForm && <WorkoutModal
        onClose={() => setShowWorkoutForm(false)}
        onEstimate={estimateWorkout}
        onSave={saveWorkout}
      />}
      {showActivityForm && <ActivityModal initialType={activityFormType} onClose={() => setShowActivityForm(false)} onSave={addActivity} />}
      {showGoals && <GoalsModal goals={goals} onClose={() => setShowGoals(false)} onSave={saveGoals} />}
      {tourStep !== null && <FeatureTour
        stepIndex={tourStep}
        mode={experienceMode}
        onSkip={finishTour}
        onNext={() => tourStep === featureTourStepsFor(experienceMode).length - 1 ? finishTour() : setTourStep(tourStep + 1)}
      />}
      {toast && <div className="toast"><span className="toast-check"><Check size={14} /></span>{toast}<button aria-label="Dismiss notification" onClick={() => setToast("")}><X size={15} /></button></div>}
    </div>
  );
}

function NavButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return <button className={`nav-item ${active ? "active" : ""}`} onClick={onClick}>{icon}<span>{label}</span>{active && <span className="nav-active-mark" />}</button>;
}

function Brand({ mobile = false }: { mobile?: boolean }) {
  return <div className={`brand${mobile ? " mobile-brand" : ""}`} aria-label="Form & Fuel">
    <span className="brand-mark"><ActivityIcon size={21} strokeWidth={2.8} /></span>
    <span>form<span className="brand-light">&fuel</span></span>
  </div>;
}

function ProfilePage({ email, profile, progressDays, progressLoading, progressError, experienceMode, goals, onSaveProfile, onSaveWeight, onChangeMode, onSignOut }: {
  email: string;
  profile: HealthProfile;
  progressDays: ProgressDay[];
  progressLoading: boolean;
  progressError: string;
  experienceMode: ExperienceMode;
  goals: Goals;
  onSaveProfile: (profile: HealthProfile) => Promise<boolean>;
  onSaveWeight: (weight: number) => Promise<boolean>;
  onChangeMode: (mode: ExperienceMode) => Promise<boolean>;
  onSignOut: () => void;
}) {
  const [form, setForm] = useState(profile);
  const [weightInput, setWeightInput] = useState(profile.weightKg?.toString() ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingWeight, setSavingWeight] = useState(false);
  const [savingMode, setSavingMode] = useState(false);

  useEffect(() => {
    setForm(profile);
    setWeightInput(profile.weightKg?.toString() ?? "");
  }, [profile]);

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

function ProgressBarChart({ title, metric, days, target, color, unit }: {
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

function ProgressMacroChart({ days, goals }: { days: ProgressDay[]; goals: Goals }) {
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

function WeightTrendChart({ days }: { days: ProgressDay[] }) {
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

function formatProgressDay(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" });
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
  const percentage = Math.max(0, Math.min(Math.round(current / target * 100), 100));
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

function EverydayActivityCard({ activities, totals, onAdd }: { activities: ActivityLog[]; totals: { calories: number; minutes: number }; onAdd: () => void }) {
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

function EverydayMovementPanel({ activities, totals, onAdd }: { activities: ActivityLog[]; totals: { calories: number; minutes: number }; onAdd: () => void }) {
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

function ActivityRow({ activity }: { activity: ActivityLog }) {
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

function FuelingCard({ totals, goals, remainingCalories, burnedCalories, onLogMeal }: {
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

function FuelMacro({ label, current, target, color }: { label: string; current: number; target: number; color: string }) {
  const remaining = Math.max(target - current, 0);
  const progress = Math.max(0, Math.min(current / target, 1)) * 100;
  return <div className="fuel-macro">
    <div><span>{label}</span><strong>{current}<small>/{target}g</small></strong></div>
    <div className={`fuel-macro-track ${color}-track`}><span style={{ width: `${progress}%` }} /></div>
    <small className="fuel-macro-left">{remaining ? `${remaining}g to goal` : "Target reached"}</small>
  </div>;
}

function TrainingPanel({ mode, workoutDone, workouts, onStart }: {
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

function Exercise({ number, name, detail, icon }: { number: string; name: string; detail: string; icon: ReactNode }) {
  return <div className="exercise-row"><span className="exercise-number">{number}</span><span className="exercise-icon">{icon}</span><span className="exercise-text"><strong>{name}</strong><small>{detail}</small></span><Check className="exercise-check" size={17} /></div>;
}

type WorkoutExerciseDraft = {
  name: string;
  sets: string;
  reps: string;
  weightKg: string;
  durationMinutes: string;
};

function WorkoutModal({ onClose, onEstimate, onSave }: {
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

function ActivityModal({ initialType = "walking", onClose, onSave }: {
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

function MealModal({
  onClose,
  onSave,
  onAnalyzePhoto,
  onDiscardPhoto,
}: {
  onClose: () => void;
  onSave: (meal: Omit<Meal, "id" | "time" | "expiresAt"> & { name: string }) => Promise<void>;
  onAnalyzePhoto: (file: File) => Promise<AnalyzedMealPhoto>;
  onDiscardPhoto: (photoPath: string) => Promise<void>;
}) {
  const [form, setForm] = useState({ name: "", calories: "", protein: "", carbs: "", fat: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [photoPreview, setPhotoPreview] = useState("");
  const photoInput = useRef<HTMLInputElement>(null);
  const pendingPhotoPath = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  async function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    input.value = "";
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPEG, PNG, or WebP meal photo.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Choose an image smaller than 10 MB.");
      return;
    }

    setAnalyzing(true);
    setError("");
    setNotice("");
    try {
      const analyzed = await onAnalyzePhoto(file);
      const previousPhotoPath = pendingPhotoPath.current;
      pendingPhotoPath.current = analyzed.photoPath;
      if (previousPhotoPath) await onDiscardPhoto(previousPhotoPath);
      setPhotoPreview(URL.createObjectURL(file));
      setForm({
        name: analyzed.name,
        calories: String(analyzed.calories),
        protein: String(analyzed.protein),
        carbs: String(analyzed.carbs),
        fat: String(analyzed.fat),
      });
      setNotice("AI estimate added. Review the values and adjust them if needed.");
    } catch (photoError) {
      setError(photoError instanceof Error ? photoError.message : "Could not analyze this photo.");
    } finally {
      setAnalyzing(false);
    }
  }

  function close() {
    if (analyzing || saving) return;
    const photoPath = pendingPhotoPath.current;
    pendingPhotoPath.current = null;
    if (photoPath) void onDiscardPhoto(photoPath);
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const values = [form.calories, form.protein, form.carbs, form.fat].map(Number);
    if (!form.name.trim() || values.some((value) => !Number.isFinite(value) || value < 0)) {
      setError("Enter a meal name and non-negative macro values."); return;
    }
    setSaving(true); setError("");
    try {
      await onSave({
        name: form.name.trim(),
        calories: values[0],
        protein: values[1],
        carbs: values[2],
        fat: values[3],
        photoPath: pendingPhotoPath.current ?? undefined,
        isEstimate: Boolean(pendingPhotoPath.current),
      });
      pendingPhotoPath.current = null;
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save your meal.");
    } finally { setSaving(false); }
  }
  return <Modal title="Log a meal" onClose={close} className="meal-modal">
    <p className="modal-intro">Add nutrition manually or upload a photo to estimate its macros.</p>
    <form onSubmit={submit}>
      <div className="meal-photo-tool">
        <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" className="visually-hidden" onChange={selectPhoto} />
        {photoPreview && <img className="meal-photo-preview" src={photoPreview} alt="Selected meal for nutrition estimate" />}
        <div className="meal-photo-copy">
          <span className="photo-prompt-icon"><Camera size={17} /></span>
          <span><strong>Estimate from a photo</strong><small>AI fills in calories, protein, carbs and fat.</small></span>
        </div>
        <button type="button" className="button button-outline meal-photo-button" onClick={() => photoInput.current?.click()} disabled={analyzing || saving}>
          <Upload size={15} /> {analyzing ? "Analyzing..." : photoPreview ? "Choose another photo" : "Upload photo"}
        </button>
      </div>
      {notice && <div className="auth-notice" role="status">{notice}</div>}
      <label className="form-label">Meal name<input placeholder="e.g. Salmon & roasted vegetables" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label className="form-label">Calories <span className="input-unit">kcal</span><input type="number" min="0" required placeholder="0" value={form.calories} onChange={(event) => setForm({ ...form, calories: event.target.value })} /></label>
      <div className="form-macro-grid">
        {(["protein", "carbs", "fat"] as const).map((field) => <label className="form-label" key={field}>{field[0].toUpperCase() + field.slice(1)} <span className="input-unit">g</span><input type="number" min="0" required placeholder="0" value={form[field]} onChange={(event) => setForm({ ...form, [field]: event.target.value })} /></label>)}
      </div>
      <div className="retention-hint"><Clock3 size={14} /> Meal logs and photos are automatically deleted after 3 days.</div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-outline" onClick={close} disabled={analyzing || saving}>Cancel</button><button type="submit" className="button button-dark" disabled={saving || analyzing}>{saving ? "Saving..." : "Save meal"}</button></div>
    </form>
  </Modal>;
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

function LifestyleChooser({ userName, onContinue }: {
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

function FeatureTour({ stepIndex, mode, onSkip, onNext }: {
  stepIndex: number;
  mode: ExperienceMode;
  onSkip: () => void;
  onNext: () => void;
}) {
  const [position, setPosition] = useState<FeatureTourPosition | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const steps = featureTourStepsFor(mode);
  const step = steps[stepIndex] ?? steps[0];

  useEffect(() => {
    let frame = 0;
    let timer = 0;

    function measure() {
      const candidates = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${step.target}"]`));
      const target = candidates.find((candidate) => {
        const bounds = candidate.getBoundingClientRect();
        return bounds.width > 0 && bounds.height > 0 && getComputedStyle(candidate).visibility !== "hidden";
      });
      if (!target) {
        setPosition({
          top: Math.max(16, (window.innerHeight - 230) / 2),
          left: 16,
          arrowLeft: 32,
          side: "above",
          spotlight: null,
        });
        return;
      }

      const bounds = target.getBoundingClientRect();
      const cardWidth = cardRef.current?.getBoundingClientRect().width ?? Math.min(380, window.innerWidth - 32);
      const cardHeight = cardRef.current?.getBoundingClientRect().height ?? 230;
      const gap = 18;
      const margin = 16;
      const left = Math.max(margin, Math.min(
        bounds.left + bounds.width / 2 - cardWidth / 2,
        window.innerWidth - cardWidth - margin,
      ));
      const roomBelow = window.innerHeight - bounds.bottom;
      const roomAbove = bounds.top;
      const placeBelow = roomBelow >= cardHeight + gap + margin || roomBelow >= roomAbove;
      const rawTop = placeBelow ? bounds.bottom + gap : bounds.top - cardHeight - gap;
      const top = Math.max(margin, Math.min(rawTop, window.innerHeight - cardHeight - margin));

      setPosition({
        top,
        left,
        arrowLeft: Math.max(20, Math.min(bounds.left + bounds.width / 2 - left, cardWidth - 20)),
        side: placeBelow ? "above" : "below",
        spotlight: {
          top: Math.max(8, bounds.top - 8),
          left: Math.max(8, bounds.left - 8),
          width: Math.min(bounds.width + 16, window.innerWidth - Math.max(8, bounds.left - 8)),
          height: Math.min(bounds.height + 16, window.innerHeight - Math.max(8, bounds.top - 8)),
        },
      });
    }

    function scheduleMeasure() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(measure);
    }

    const candidates = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${step.target}"]`));
    const target = candidates.find((candidate) => candidate.getBoundingClientRect().width > 0);
    target?.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    scheduleMeasure();
    timer = window.setTimeout(scheduleMeasure, 300);
    window.addEventListener("resize", scheduleMeasure);
    window.addEventListener("scroll", scheduleMeasure, true);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener("resize", scheduleMeasure);
      window.removeEventListener("scroll", scheduleMeasure, true);
    };
  }, [mode, step.target]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onSkip();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onSkip]);

  return <>
    <div className="feature-tour-backdrop" aria-hidden="true" />
    {position?.spotlight && <div
      className="feature-tour-spotlight"
      aria-hidden="true"
      style={{
        top: position.spotlight.top,
        left: position.spotlight.left,
        width: position.spotlight.width,
        height: position.spotlight.height,
      }}
    />}
    <section
      ref={cardRef}
      className={`feature-tour-card${position ? " positioned" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="feature-tour-title"
      aria-describedby="feature-tour-description"
      data-arrow={position?.side ?? "above"}
      style={position ? {
        top: position.top,
        left: position.left,
        "--tour-arrow-left": `${position.arrowLeft}px`,
      } as React.CSSProperties : undefined}
    >
      <div className="feature-tour-topline">
        <span className="feature-tour-icon"><Sparkles size={16} /></span>
        <span>QUICK TOUR · {stepIndex + 1} OF {steps.length}</span>
        <button className="feature-tour-close" type="button" aria-label="Skip guide" onClick={onSkip}><X size={17} /></button>
      </div>
      <div className="feature-tour-progress" aria-hidden="true">
        {steps.map((tourStep, index) => <span className={index <= stepIndex ? "active" : ""} key={tourStep.target} />)}
      </div>
      <h2 id="feature-tour-title">{step.title}</h2>
      <p id="feature-tour-description">{step.description}</p>
      {step.target === "tour-photo" && <div className="feature-tour-nutrition">
        <div className="section-kicker">PHOTO ESTIMATE PREFILLS</div>
        <div className="feature-tour-nutrition-grid">
          <span>Calories<small>kcal</small></span>
          <span>Protein<small>g</small></span>
          <span>Carbs<small>g</small></span>
          <span>Fat<small>g</small></span>
        </div>
        <div className="feature-tour-photo-flow">Choose image <ArrowRight size={12} /> Review values <ArrowRight size={12} /> Save meal</div>
      </div>}
      <div className="feature-tour-actions">
        <button className="feature-tour-skip" type="button" onClick={onSkip}>Skip guide</button>
        <button className="button button-dark" type="button" onClick={onNext}>
          {stepIndex === steps.length - 1 ? "Done" : "Next"} <ArrowRight size={15} />
        </button>
      </div>
    </section>
  </>;
}

function avatarInitial(email: string) {
  return email.trim().charAt(0).toUpperCase() || "U";
}

function AuthLoading({ message = "Checking your account..." }: { message?: string }) {
  return <main className="auth-screen auth-loading-screen">
    <div className="auth-loading"><span className="brand-mark"><ActivityIcon size={21} /></span><span>{message}</span></div>
  </main>;
}

function AuthPage({ configured }: { configured: boolean }) {
  const [username, setUsername] = useState("");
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
    if (signUp && !username.trim()) {
      setError("Enter a username for your profile.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = signUp
        ? await supabase.auth.signUp({
          email,
          password,
          options: { data: { username: username.trim() } },
        })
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
      <span className="brand-mark"><ActivityIcon size={21} strokeWidth={2.8} /></span>
      <span>form<span className="brand-light">&fuel</span></span>
    </a>
    <section className="auth-card">
      <div className="auth-icon"><UserRound size={21} /></div>
      <div className="section-kicker">YOUR DAILY RESET</div>
      <h1>{signUp ? "Start with a little progress." : "Welcome back."}</h1>
      <p className="auth-intro">{signUp ? "Create an account to track meals, build healthy habits, and keep your plan in sync." : "Sign in to pick up where you left off."}</p>
      <form className="auth-form" onSubmit={submit}>
        {signUp && <label className="form-label">Username<input type="text" required minLength={2} maxLength={50} autoComplete="nickname" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="How should we address you?" /></label>}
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

function Modal({ title, onClose, children, className = "" }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) { if (event.key === "Escape") onClose(); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className={`modal-card ${className}`} role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-header"><h2 id="modal-title">{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div>{children}</section></div>;
}

export default App;
