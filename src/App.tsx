import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import {
  Activity as ActivityIcon, ArrowRight, ArrowUpRight, Bell, Bike, BedDouble,
  Camera, Check, CheckCircle2, CircleHelp, Clock3, Dumbbell, FileText, Flame, Footprints, Heart, Home, Leaf, Lock, LogOut, MessageCircle, Plus,
  Menu, Salad, Search, Send, Settings2, ShieldCheck, Sparkles, Upload, UserRound, Users, X,
} from "lucide-react";
import { supabase } from "./lib/supabase";
import { Capacitor } from "@capacitor/core";
import { Camera as CapacitorCamera, CameraResultType, CameraSource } from "@capacitor/camera";

type MealItemRecord = {
  name: string;
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};
type Meal = {
  id: string;
  name: string;
  time: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  items?: MealItemRecord[];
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
type AnalyzedMealItem = MealItemRecord;
type MealEstimate = Pick<Meal, "name" | "calories" | "protein" | "carbs" | "fat">;
type AnalyzedMealPhoto = MealEstimate & { items: AnalyzedMealItem[]; photoPath: string };
type Tab = "overview" | "nutrition" | "training" | "profile" | "notifications" | "dietitian";
type PortalRole = "owner" | "dietitian";
type DietitianApplication = {
  application_status: "pending" | "approved" | "rejected";
  full_name: string;
  credential: string;
  submitted_at: string;
};
type DietitianOption = { user_id: string; display_name: string };
type DietitianReview = {
  review_date: string;
  status: "approved" | "needs_attention";
  goals_met: boolean;
  remark: string | null;
};
type SharedClient = {
  userId: string;
  username: string;
  profile: HealthProfile;
  goals: Goals;
  progressDays: ProgressDay[];
  reviews: DietitianReview[];
};
type DietitianApplicationRow = {
  user_id: string;
  email: string;
  full_name: string;
  credential: string;
  submitted_at: string;
};
type UserNotification = {
  id: string;
  notification_type: "goal_update" | "dietitian_review" | "dietitian_application";
  title: string;
  body: string;
  created_at: string;
  expires_at: string;
  read_at: string | null;
};
type ChatMessage = { role: "user" | "assistant"; content: string };
type FoodItem = {
  food_code: string;
  recipe_name: string;
  energy_kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
  bowl_g: number | null;
};
type Plan = "free" | "pro" | "max";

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

function loadRazorpayScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if ("Razorpay" in window) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load the payment gateway. Check your connection."));
    document.body.appendChild(script);
  });
}

function App() {
  const [tab, setTab] = useState<Tab>("overview");
  const isAdminRoute = window.location.pathname.replace(/\/+$/, "") === "/admin";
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
  const [plan, setPlan] = useState<Plan>("free");
  const [planBusy, setPlanBusy] = useState<Plan | null>(null);
  const [progressDays, setProgressDays] = useState<ProgressDay[]>(() => recentDateKeys().map(emptyProgressDay));
  const [progressLoading, setProgressLoading] = useState(false);
  const [progressError, setProgressError] = useState("");
  const [toast, setToast] = useState("");
  const [portalRoles, setPortalRoles] = useState<PortalRole[]>([]);
  const [dietitianApplication, setDietitianApplication] = useState<DietitianApplication | null>(null);
  const [dietitianDirectory, setDietitianDirectory] = useState<DietitianOption[]>([]);
  const [sharedDietitianId, setSharedDietitianId] = useState<string | null>(null);
  const [portalError, setPortalError] = useState("");
  const [portalLoading, setPortalLoading] = useState(false);
  const [portalRefreshToken, setPortalRefreshToken] = useState(0);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState("");
  const [dietitianClients, setDietitianClients] = useState<SharedClient[]>([]);
  const [dietitianApplications, setDietitianApplications] = useState<DietitianApplicationRow[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState("");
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
  const unreadNotificationCount = notifications.filter((notification) => !notification.read_at).length;

  const coachContext = useMemo(() => [
    `Dashboard mode: ${experienceMode}.`,
    `Daily targets: ${goals.calories} kcal, protein ${goals.protein}g, carbs ${goals.carbs}g, fat ${goals.fat}g.`,
    `Recently logged totals: ${Math.round(totals.calories)} kcal eaten, ${Math.round(totals.protein)}g protein, ${Math.round(totals.carbs)}g carbs, ${Math.round(totals.fat)}g fat, ${Math.round(activityTotals.calories)} activity kcal.`,
    healthProfile.fullName ? `Name: ${healthProfile.fullName}.` : "",
    healthProfile.fitnessGoal ? `Fitness goal: ${healthProfile.fitnessGoal}.` : "",
    healthProfile.activityLevel ? `Activity level: ${healthProfile.activityLevel}.` : "",
    healthProfile.weightKg !== null ? `Latest weight: ${healthProfile.weightKg} kg.` : "",
  ].filter(Boolean).join(" "), [experienceMode, goals, totals, activityTotals, healthProfile]);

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
        supabase!.from("meal_logs").select("id,name,calories,protein,carbs,fat,items,photo_path,created_at")
          .gte("created_at", startOfDay.toISOString()).order("created_at", { ascending: true }),
        supabase!.from("activity_logs").select("id,activity_type,duration_minutes,calories_burned,workout_details,created_at")
          .gte("created_at", startOfDay.toISOString()).order("created_at", { ascending: true }),
        supabase!.from("profiles").select("username,full_name,date_of_birth,height_cm,weight_kg,activity_level,fitness_goal,activity_mode,experience_mode,calories,protein,carbs,fat,plan")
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
        items: Array.isArray(meal.items) ? meal.items as MealItemRecord[] : undefined,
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
        setPlan(profileResult.data.plan === "pro" || profileResult.data.plan === "max" ? profileResult.data.plan : "free");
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
    if (!session || !supabase) {
      setPlan("free");
      setPlanBusy(null);
      setPortalRoles([]);
      setDietitianApplication(null);
      setDietitianDirectory([]);
      setSharedDietitianId(null);
      setNotifications([]);
      setPortalError("");
      setPortalLoading(false);
      return;
    }

    let active = true;
    setPortalLoading(true);
    setPortalError("");
    async function loadPortalAccess() {
      const now = new Date().toISOString();
      const [roleResult, applicationResult, assignmentResult, directoryResult, notificationResult] = await Promise.all([
        supabase!.from("app_roles").select("role").eq("user_id", session!.userId),
        supabase!.from("dietitian_applications").select("application_status,full_name,credential,submitted_at")
          .eq("user_id", session!.userId).maybeSingle(),
        supabase!.from("dietitian_assignments").select("dietitian_id").eq("user_id", session!.userId).maybeSingle(),
        supabase!.from("dietitian_directory").select("user_id,display_name").eq("is_active", true).order("display_name"),
        supabase!.from("user_notifications").select("id,notification_type,title,body,created_at,expires_at,read_at")
          .gt("expires_at", now).order("created_at", { ascending: false }),
      ]);
      const failure = roleResult.error || applicationResult.error || assignmentResult.error || directoryResult.error || notificationResult.error;
      if (failure) throw new Error(failure.message);
      if (!active) return;
      setPortalRoles((roleResult.data ?? []).flatMap((row) =>
        row.role === "owner" || row.role === "dietitian" ? [row.role] : [],
      ));
      setDietitianApplication(applicationResult.data ?? null);
      setSharedDietitianId(assignmentResult.data?.dietitian_id ?? null);
      setDietitianDirectory(directoryResult.data ?? []);
      setNotifications(notificationResult.data ?? []);
    }
    void loadPortalAccess()
      .catch((error: unknown) => {
        if (active) setPortalError(error instanceof Error ? error.message : "Could not load dietitian portal access.");
      })
      .finally(() => {
        if (active) setPortalLoading(false);
      });
    return () => { active = false; };
  }, [session?.userId, portalRefreshToken]);

  useEffect(() => {
    if (tab !== "notifications" || !session || !supabase) return;
    let active = true;
    setNotificationsLoading(true);
    setNotificationsError("");
    async function loadNotifications() {
      const { data, error } = await supabase!.from("user_notifications")
        .select("id,notification_type,title,body,created_at,expires_at,read_at")
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      if (active) setNotifications(data ?? []);
    }
    void loadNotifications()
      .catch((error: unknown) => {
        if (active) setNotificationsError(error instanceof Error ? error.message : "Could not load notifications.");
      })
      .finally(() => {
        if (active) setNotificationsLoading(false);
      });
    return () => { active = false; };
  }, [tab, session?.userId, portalRefreshToken]);

  useEffect(() => {
    if ((!isAdminRoute && tab !== "dietitian") || !session || !supabase) return;
    if (!portalRoles.includes("owner") && !portalRoles.includes("dietitian")) return;
    let active = true;
    setAdminLoading(true);
    setAdminError("");

    async function loadDietitianWorkspace() {
      let applications: DietitianApplicationRow[] = [];
      let clients: SharedClient[] = [];
      if (portalRoles.includes("owner")) {
        const result = await supabase!.from("dietitian_applications")
          .select("user_id,email,full_name,credential,submitted_at")
          .eq("application_status", "pending")
          .order("submitted_at", { ascending: true });
        if (result.error) throw new Error(result.error.message);
        applications = result.data ?? [];
      }

      if (portalRoles.includes("dietitian")) {
        const assignmentResult = await supabase!.from("dietitian_assignments")
          .select("user_id").eq("dietitian_id", session!.userId);
        if (assignmentResult.error) throw new Error(assignmentResult.error.message);
        const userIds = (assignmentResult.data ?? []).map((assignment) => assignment.user_id);
        if (userIds.length) {
          const dates = recentDateKeys();
          const rangeStart = new Date(`${dates[0]}T00:00:00`);
          const now = new Date().toISOString();
          const [profileResult, mealResult, activityResult, weightResult, reviewResult] = await Promise.all([
            supabase!.from("profiles")
              .select("id,username,full_name,date_of_birth,height_cm,weight_kg,activity_level,fitness_goal,calories,protein,carbs,fat")
              .in("id", userIds),
            supabase!.from("meal_logs").select("user_id,created_at,calories,protein,carbs,fat")
              .in("user_id", userIds).gte("created_at", rangeStart.toISOString()).gt("expires_at", now),
            supabase!.from("activity_logs").select("user_id,created_at,calories_burned")
              .in("user_id", userIds).gte("created_at", rangeStart.toISOString()).gt("expires_at", now),
            supabase!.from("weight_checkins").select("user_id,checkin_date,weight_kg")
              .in("user_id", userIds).gte("checkin_date", dates[0]).gt("expires_at", now),
            supabase!.from("dietitian_reviews").select("user_id,review_date,status,goals_met,remark")
              .in("user_id", userIds).gte("review_date", dates[0]).gt("expires_at", now),
          ]);
          const failure = profileResult.error || mealResult.error || activityResult.error || weightResult.error || reviewResult.error;
          if (failure) throw new Error(failure.message);
          const progress = new Map(userIds.map((id) => [id, new Map(dates.map((date) => [date, emptyProgressDay(date)]))]));
          for (const meal of mealResult.data ?? []) {
            const day = progress.get(meal.user_id)?.get(dateKey(new Date(meal.created_at)));
            if (!day) continue;
            day.calories += meal.calories;
            day.protein += Number(meal.protein);
            day.carbs += Number(meal.carbs);
            day.fat += Number(meal.fat);
          }
          for (const activity of activityResult.data ?? []) {
            const day = progress.get(activity.user_id)?.get(dateKey(new Date(activity.created_at)));
            if (day) day.activityCalories += activity.calories_burned;
          }
          for (const checkin of weightResult.data ?? []) {
            const day = progress.get(checkin.user_id)?.get(checkin.checkin_date);
            if (day) day.weightKg = Number(checkin.weight_kg);
          }
          const reviews = new Map<string, DietitianReview[]>();
          for (const review of reviewResult.data ?? []) {
            const items = reviews.get(review.user_id) ?? [];
            items.push({
              review_date: review.review_date,
              status: review.status,
              goals_met: review.goals_met,
              remark: review.remark,
            });
            reviews.set(review.user_id, items);
          }
          clients = (profileResult.data ?? []).map((profile) => ({
            userId: profile.id,
            username: profile.username || profile.full_name || "Member",
            profile: {
              fullName: profile.full_name ?? "",
              dateOfBirth: profile.date_of_birth ?? "",
              heightCm: profile.height_cm === null ? null : Number(profile.height_cm),
              weightKg: profile.weight_kg === null ? null : Number(profile.weight_kg),
              activityLevel: profile.activity_level ?? "",
              fitnessGoal: profile.fitness_goal ?? "",
            },
            goals: {
              calories: profile.calories,
              protein: profile.protein,
              carbs: profile.carbs,
              fat: profile.fat,
            },
            progressDays: dates.map((date) => progress.get(profile.id)?.get(date) ?? emptyProgressDay(date)),
            reviews: reviews.get(profile.id) ?? [],
          }));
        }
      }
      if (active) {
        setDietitianApplications(applications);
        setDietitianClients(clients);
      }
    }

    void loadDietitianWorkspace()
      .catch((error: unknown) => {
        if (active) setAdminError(error instanceof Error ? error.message : "Could not load the dietitian workspace.");
      })
      .finally(() => {
        if (active) setAdminLoading(false);
      });
    return () => { active = false; };
  }, [tab, isAdminRoute, session?.userId, portalRoles, portalRefreshToken]);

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
        items: newMeal.items ?? null,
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
      const estimate = data as MealEstimate & { items?: AnalyzedMealItem[] };
      const items = Array.isArray(estimate.items) ? estimate.items : [];
      return {
        name: estimate.name,
        calories: estimate.calories,
        protein: estimate.protein,
        carbs: estimate.carbs,
        fat: estimate.fat,
        items,
        photoPath: photoPath,
      };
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
        items: analyzedPhoto.items.length ? analyzedPhoto.items : null,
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

  async function requestDietitianAccess(fullName: string, credential: string): Promise<boolean> {
    if (!supabase || !session) return false;
    const { error } = await supabase.rpc("request_dietitian_access", {
      p_full_name: fullName.trim(),
      p_credential: credential.trim(),
    });
    if (error) {
      setToast(`Could not submit the dietitian application: ${error.message}`);
      return false;
    }
    setPortalRefreshToken((value) => value + 1);
    setToast("Application submitted. Confirm your email to activate dietitian access.");
    return true;
  }

  async function shareWithDietitian(dietitianId: string): Promise<boolean> {
    if (!supabase || !session) return false;
    const { error } = await supabase.from("dietitian_assignments").upsert(
      { user_id: session.userId, dietitian_id: dietitianId },
      { onConflict: "user_id" },
    );
    if (error) {
      setToast(`Could not share progress with this dietitian: ${error.message}`);
      return false;
    }
    setSharedDietitianId(dietitianId);
    setPortalRefreshToken((value) => value + 1);
    setToast("Your progress is now shared with the selected dietitian.");
    return true;
  }

  async function revokeDietitianSharing(): Promise<boolean> {
    if (!supabase || !session) return false;
    const { error } = await supabase.from("dietitian_assignments").delete().eq("user_id", session.userId);
    if (error) {
      setToast(`Could not revoke progress sharing: ${error.message}`);
      return false;
    }
    setSharedDietitianId(null);
    setPortalRefreshToken((value) => value + 1);
    setToast("Progress sharing has been revoked.");
    return true;
  }

  async function saveClientGoals(userId: string, newGoals: Goals): Promise<boolean> {
    if (!supabase) return false;
    const { error } = await supabase.rpc("set_shared_nutrition_goals", {
      p_user_id: userId,
      p_calories: newGoals.calories,
      p_protein: newGoals.protein,
      p_carbs: newGoals.carbs,
      p_fat: newGoals.fat,
    });
    if (error) {
      setToast(`Could not update nutrition goals: ${error.message}`);
      return false;
    }
    setPortalRefreshToken((value) => value + 1);
    setToast("Nutrition goals updated and user notified.");
    return true;
  }

  async function submitDietitianReview(userId: string, reviewDate: string, approve: boolean, remark: string): Promise<boolean> {
    if (!supabase) return false;
    const { error } = await supabase.rpc("submit_dietitian_review", {
      p_user_id: userId,
      p_review_date: reviewDate,
      p_approve: approve,
      p_remark: remark.trim() || null,
      p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    });
    if (error) {
      setToast(`Could not submit this review: ${error.message}`);
      return false;
    }
    setPortalRefreshToken((value) => value + 1);
    setToast(approve ? "Day approved and user notified." : "Feedback sent to the user.");
    return true;
  }

  async function decideDietitianApplication(userId: string, approve: boolean): Promise<boolean> {
    if (!supabase) return false;
    const { error } = await supabase.rpc("owner_decide_dietitian_application", {
      p_user_id: userId,
      p_approve: approve,
    });
    if (error) {
      setToast(`Could not update the application: ${error.message}`);
      return false;
    }
    setPortalRefreshToken((value) => value + 1);
    setToast(approve ? "Application approved." : "Application declined.");
    return true;
  }

  async function markNotificationRead(notificationId: string): Promise<boolean> {
    if (!supabase) return false;
    const { error } = await supabase.rpc("mark_user_notification_read", {
      p_notification_id: notificationId,
    });
    if (error) {
      setToast(`Could not mark notification as read: ${error.message}`);
      return false;
    }
    setNotifications((items) => items.map((item) => item.id === notificationId
      ? { ...item, read_at: item.read_at ?? new Date().toISOString() }
      : item));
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

  async function startCheckout(target: Exclude<Plan, "free">) {
    if (!supabase || !session || planBusy) return;
    setPlanBusy(target);
    try {
      const { data, error } = await supabase.functions.invoke("razorpay-checkout", { body: { plan: target } });
      if (error) throw new Error(await functionErrorMessage(error, "Could not start checkout."));
      if (!data || typeof data.subscriptionId !== "string" || typeof data.keyId !== "string") {
        throw new Error("Checkout returned an incomplete response.");
      }
      await loadRazorpayScript();
      const RazorpayCheckout = (window as unknown as { Razorpay: new (options: Record<string, unknown>) => { open: () => void } }).Razorpay;
      const checkout = new RazorpayCheckout({
        key: data.keyId,
        subscription_id: data.subscriptionId,
        name: "Form & Fuel",
        description: data.description ?? `${target === "pro" ? "Pro" : "Max"} plan - billed monthly`,
        theme: { color: "#2f6b45" },
        handler: () => {
          void (async () => {
            try {
              const { data: sync, error: syncError } = await supabase!.functions.invoke("razorpay-sync", {
                body: { subscriptionId: data.subscriptionId },
              });
              if (syncError) throw syncError;
              if (sync && (sync.plan === "pro" || sync.plan === "max")) {
                setPlan(sync.plan);
                setToast(sync.status === "active"
                  ? `Welcome to Form & Fuel ${sync.plan === "pro" ? "Pro" : "Max"}!`
                  : "Payment received - your plan activates once billing confirms.");
              } else {
                setToast("Payment received - your plan activates shortly.");
              }
            } catch {
              setToast("Payment received - your plan activates shortly.");
            }
          })();
        },
        modal: { ondismiss: () => setToast("Checkout cancelled.") },
      });
      checkout.open();
    } catch (checkoutError) {
      setToast(checkoutError instanceof Error ? checkoutError.message : "Could not start checkout.");
    } finally {
      setPlanBusy(null);
    }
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
  if (!session) return isAdminRoute ? <AdminAuthPage configured={Boolean(supabase)} /> : <AuthPage configured={Boolean(supabase)} />;
  if (profileLoading) return <AuthLoading message="Preparing your dashboard..." />;
  if (isAdminRoute) return <AdminRoutePage
    roles={portalRoles}
    application={dietitianApplication}
    applications={dietitianApplications}
    clients={dietitianClients}
    portalLoading={portalLoading}
    portalError={portalError}
    adminLoading={adminLoading}
    adminError={adminError}
    onRequestAccess={requestDietitianAccess}
    onDecide={decideDietitianApplication}
    onSaveGoals={saveClientGoals}
    onReview={submitDietitianReview}
    onOwnerClaimed={() => setPortalRefreshToken((value) => value + 1)}
    onSignOut={signOut}
    toast={toast}
    onDismissToast={() => setToast("")}
  />;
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
          <NavButton active={tab === "notifications"} onClick={() => setTab("notifications")} icon={<Bell size={18} />} label="Notifications" />
          {(portalRoles.includes("owner") || portalRoles.includes("dietitian")) && <NavButton active={tab === "dietitian"} onClick={() => setTab("dietitian")} icon={<Users size={18} />} label="Dietitian admin" />}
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
              <NavButton active={tab === "notifications"} onClick={() => { setTab("notifications"); setMobileNavOpen(false); }} icon={<Bell size={17} />} label="Notifications" />
              {(portalRoles.includes("owner") || portalRoles.includes("dietitian")) && <NavButton active={tab === "dietitian"} onClick={() => { setTab("dietitian"); setMobileNavOpen(false); }} icon={<Users size={17} />} label="Dietitian admin" />}
            </div>
          </nav>
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{tab === "overview" ? "Overview" : tab === "nutrition" ? "Nutrition" : tab === "profile" ? "Profile & progress" : tab === "notifications" ? "Notifications" : tab === "dietitian" ? "Dietitian admin" : experienceMode === "training" ? "Training plan" : "Everyday movement"}</strong></div>
          <div className="topbar-actions">
            <div className="today-pill"><span className="status-dot" /> {new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</div>
            <button className={`icon-button notification-button ${unreadNotificationCount ? "has-unread" : ""}`} aria-label={`Notifications${unreadNotificationCount ? `, ${unreadNotificationCount} unread` : ""}`} onClick={() => setTab("notifications")}><Bell size={18} />{unreadNotificationCount > 0 && <span className="notification-count">{unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}</span>}</button>
            <button className="top-avatar" aria-label="Open profile and progress" title="Profile and progress" data-tour="tour-profile" onClick={() => setTab("profile")}>
              {avatarInitial(userName)}<i className="avatar-online" />
            </button>
          </div>
        </header>

        <div className="page-wrap">
          {tab === "profile" ? <ProfilePage
            email={session.email}
            profile={healthProfile}
            progressDays={progressDays}
            progressLoading={progressLoading}
            progressError={progressError}
            experienceMode={experienceMode}
            goals={goals}
            dietitianApplication={dietitianApplication}
            dietitianDirectory={dietitianDirectory}
            sharedDietitianId={sharedDietitianId}
            portalRoles={portalRoles}
            portalLoading={portalLoading}
            portalError={portalError}
            onRequestDietitianAccess={requestDietitianAccess}
            onShareWithDietitian={shareWithDietitian}
            onRevokeDietitianSharing={revokeDietitianSharing}
            onSaveProfile={saveHealthProfile}
            onSaveWeight={saveWeightCheckin}
            onChangeMode={changeExperienceMode}
            onSignOut={signOut}
            plan={plan}
            planBusy={planBusy}
            onUpgrade={startCheckout}
          /> : tab === "notifications" ? <NotificationsPage notifications={notifications} loading={notificationsLoading} error={notificationsError} onMarkRead={markNotificationRead} /> : tab === "dietitian" ? <DietitianPortalPage
            roles={portalRoles}
            applications={dietitianApplications}
            clients={dietitianClients}
            loading={adminLoading}
            error={adminError}
            onDecide={decideDietitianApplication}
            onSaveGoals={saveClientGoals}
            onReview={submitDietitianReview}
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
        plan={plan}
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
      <CoachChat userId={session?.userId ?? null} context={coachContext} available={Boolean(supabase && session)} plan={plan} />
      {toast && <div className="toast"><span className="toast-check"><Check size={14} /></span>{toast}<button aria-label="Dismiss notification" onClick={() => setToast("")}><X size={15} /></button></div>}
    </div>
  );
}

const coachSuggestions = [
  "What should I eat to hit my protein goal?",
  "Give me a healthy high-protein snack idea",
  "How can I improve my workout routine?",
  "What does net calories mean?",
];

function CoachChat({ userId, context, available, plan }: { userId: string | null; context: string; available: boolean; plan: Plan }) {
  const storageKey = `formfuel-chat:${userId ?? "guest"}`;
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => readStored(storageKey, [] as ChatMessage[]));
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages(readStored(`formfuel-chat:${userId ?? "guest"}`, [] as ChatMessage[]));
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-50)));
    } catch {
      // Chat history is best-effort local storage only.
    }
  }, [messages, storageKey, userId]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, sending, open]);

  const locked = available && plan === "free";

  async function send(text: string) {
    const content = text.trim();
    if (!content || sending || locked) return;
    const nextMessages = [...messages, { role: "user" as const, content }];
    setMessages(nextMessages);
    setInput("");
    setSending(true);
    try {
      if (!available || !supabase) throw new Error("unavailable");
      const { data, error } = await supabase.functions.invoke("coach-chat", {
        body: { messages: nextMessages.slice(-12), context },
      });
      if (error) throw new Error(await functionErrorMessage(error, "The coach could not reply. Please try again."));
      const reply = data && typeof data === "object" && "reply" in data && typeof data.reply === "string"
        ? data.reply.trim()
        : "";
      if (!reply) throw new Error("The coach returned an empty reply. Please try again.");
      setMessages((previous) => [...previous, { role: "assistant", content: reply }]);
    } catch (error) {
      setMessages((previous) => [...previous, {
        role: "assistant",
        content: available
          ? error instanceof Error && error.message !== "unavailable" ? error.message : "The coach could not reply. Please try again."
          : "The coach needs a Supabase connection, so it is unavailable in demo mode.",
      }]);
    } finally {
      setSending(false);
    }
  }

  return <>
    {open && <section className="coach-panel" role="dialog" aria-modal="false" aria-label="Nutrition coach">
      <header className="coach-header">
        <div className="coach-header-copy">
          <span className="coach-avatar"><Sparkles size={15} /></span>
          <div><strong>Fuel coach</strong><span>Nutrition, workouts &amp; health</span></div>
        </div>
        <button className="icon-button" aria-label="Close coach" onClick={() => setOpen(false)}><X size={17} /></button>
      </header>
      {locked ? <div className="coach-locked">
        <Sparkles size={22} />
        <strong>Fuel coach is a Pro feature</strong>
        <p>Get personalized nutrition and workout guidance. Upgrade to Pro or Max in Profile &amp; progress.</p>
      </div> : <>
      <div className="coach-messages" ref={listRef}>
        {messages.length === 0 && <div className="coach-message assistant">
          Hi! I can help with meals, macros, calorie balance, workouts, recovery, and healthy habits. What would you like to know?
        </div>}
        {messages.map((message, index) => <div className={`coach-message ${message.role}`} key={index}>{message.content}</div>)}
        {sending && <div className="coach-message assistant coach-typing">Thinking…</div>}
      </div>
      {messages.length === 0 && <div className="coach-suggestions">
        {coachSuggestions.map((suggestion) => <button type="button" key={suggestion} onClick={() => void send(suggestion)}>{suggestion}</button>)}
      </div>}
      <form className="coach-input" onSubmit={(event) => { event.preventDefault(); void send(input); }}>
        <input
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Ask about food, workouts, or health..."
          maxLength={2000}
          aria-label="Message the coach"
        />
        <button type="submit" aria-label="Send message" disabled={sending || !input.trim()}><Send size={15} /></button>
      </form>
      <p className="coach-disclaimer">General wellness guidance only — not medical advice.</p>
      </>}
    </section>}
    <button
      className={`coach-fab ${open ? "open" : ""}`}
      aria-label={open ? "Close nutrition coach" : "Open nutrition coach"}
      onClick={() => setOpen((value) => !value)}
    >
      {open ? <X size={21} /> : <MessageCircle size={21} />}
    </button>
  </>;
}

function NavButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return <button className={`nav-item ${active ? "active" : ""}`} onClick={onClick}>{icon}<span>{label}</span>{active && <span className="nav-active-mark" />}</button>;
}

function Brand() {
  return <div className="brand" aria-label="Form & Fuel">
    <span className="brand-mark"><ActivityIcon size={21} strokeWidth={2.8} /></span>
    <span>form<span className="brand-light">&fuel</span></span>
  </div>;
}

function ProfilePage({ email, profile, progressDays, progressLoading, progressError, experienceMode, goals, dietitianApplication, dietitianDirectory, sharedDietitianId, portalRoles, portalLoading, portalError, onRequestDietitianAccess, onShareWithDietitian, onRevokeDietitianSharing, onSaveProfile, onSaveWeight, onChangeMode, onSignOut, plan, planBusy, onUpgrade }: {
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

    <section className="card subscription-card">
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
    </section>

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

function dailyGoalsMet(day: ProgressDay, goals: Goals): boolean {
  const withinRange = (value: number, target: number) => value >= target * 0.9 && value <= target * 1.1;
  return withinRange(day.calories - day.activityCalories, goals.calories)
    && withinRange(day.protein, goals.protein)
    && withinRange(day.carbs, goals.carbs)
    && withinRange(day.fat, goals.fat);
}

function NotificationsPage({ notifications, loading, error, onMarkRead }: {
  notifications: UserNotification[];
  loading: boolean;
  error: string;
  onMarkRead: (notificationId: string) => Promise<boolean>;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const unreadCount = notifications.filter((notification) => !notification.read_at).length;

  async function markRead(id: string) {
    setBusyId(id);
    try {
      await onMarkRead(id);
    } finally {
      setBusyId(null);
    }
  }

  return <div className="portal-page">
    <div className="page-heading">
      <div><div className="eyebrow">YOUR UPDATES</div><h1>Notifications</h1><p>Dietitian feedback and nutrition goal changes shared with you.</p></div>
      {unreadCount > 0 && <span className="unread-summary">{unreadCount} unread</span>}
    </div>
    <div className="retention-hint portal-retention"><Clock3 size={14} /> Notifications are automatically removed after 3 days.</div>
    {loading && <div className="card portal-empty">Loading your notifications...</div>}
    {error && <div className="form-error" role="alert">Could not load notifications: {error}</div>}
    {!loading && !error && !notifications.length && <div className="card portal-empty"><Bell size={20} /><strong>You're all caught up.</strong><span>Dietitian reviews and goal updates will appear here.</span></div>}
    {!loading && !error && notifications.length > 0 && <div className="notification-list">
      {notifications.map((notification) => <article className={`card notification-card ${notification.read_at ? "is-read" : "is-unread"}`} key={notification.id}>
        <div className="notification-card-icon">{notification.notification_type === "dietitian_review" ? <CheckCircle2 size={17} /> : <FileText size={17} />}</div>
        <div className="notification-card-copy">
          <div className="notification-card-title"><strong>{notification.title}</strong>{!notification.read_at && <span>NEW</span>}</div>
          <p>{notification.body}</p>
          <small>{new Date(notification.created_at).toLocaleString()}</small>
        </div>
        {!notification.read_at && <button className="button button-outline" disabled={busyId === notification.id} onClick={() => void markRead(notification.id)}>{busyId === notification.id ? "Saving..." : "Mark read"}</button>}
      </article>)}
    </div>}
  </div>;
}

function DietitianPortalPage({ roles, applications, clients, loading, error, onDecide, onSaveGoals, onReview }: {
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

function DietitianClientCard({ client, onSaveGoals, onReview }: {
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
  plan,
  onClose,
  onSave,
  onAnalyzePhoto,
  onDiscardPhoto,
}: {
  plan: Plan;
  onClose: () => void;
  onSave: (meal: Omit<Meal, "id" | "time" | "expiresAt"> & { name: string }) => Promise<void>;
  onAnalyzePhoto: (file: File) => Promise<AnalyzedMealPhoto>;
  onDiscardPhoto: (photoPath: string) => Promise<void>;
}) {
  const [form, setForm] = useState({ name: "" });
  const [items, setItems] = useState<MealItemDraft[]>(() => [newMealItemDraft()]);
  const [totals, setTotals] = useState({ calories: "", protein: "", carbs: "", fat: "" });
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

  const itemsSignature = items.map((item) => [
    item.food?.food_code ?? "",
    item.custom ? "custom" : "db",
    item.amount,
    item.unit,
    item.macros.calories,
    item.macros.protein,
    item.macros.carbs,
    item.macros.fat,
  ].join(":")).join("|");

  useEffect(() => {
    const sum = { calories: 0, protein: 0, carbs: 0, fat: 0 };
    for (const item of items) {
      const macros = mealItemMacros(item);
      sum.calories += macros.calories;
      sum.protein += macros.protein;
      sum.carbs += macros.carbs;
      sum.fat += macros.fat;
    }
    setTotals({
      calories: String(Math.round(sum.calories)),
      protein: String(Math.round(sum.protein * 10) / 10),
      carbs: String(Math.round(sum.carbs * 10) / 10),
      fat: String(Math.round(sum.fat * 10) / 10),
    });
    // itemsSignature captures every field that changes the computed totals.
  }, [itemsSignature]);

  function updateItem(id: string, patch: Partial<MealItemDraft>) {
    setItems((previous) => previous.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  function pickFoodForItem(id: string, food: FoodItem) {
    setItems((previous) => previous.map((item) => item.id === id
      ? { ...item, name: food.recipe_name, food, custom: false }
      : item));
  }

  async function fillItemsFromMealName(mealName: string) {
    if (plan === "free") {
      setNotice("Food suggestions require a Pro or Max plan.");
      return;
    }
    const tokens = mealName.toLowerCase().split(/[^a-zA-Z]+/).filter((token) => token.length >= 3).slice(0, 4);
    if (!tokens.length) {
      setNotice("Enter a meal name to find matching foods.");
      return;
    }
    const found: FoodItem[] = [];
    const seen = new Set<string>();
    for (const token of tokens) {
      const matches = await searchFoodItems(token, 3, "ingredient");
      for (const match of matches) {
        if (seen.has(match.food_code)) continue;
        seen.add(match.food_code);
        found.push(match);
        if (found.length >= 5) break;
      }
      if (found.length >= 5) break;
    }
    if (!found.length) {
      setNotice(`No ingredient matches found for "${mealName}". Add foods manually.`);
      return;
    }
    setItems(found.map((food) => ({
      id: crypto.randomUUID(),
      name: food.recipe_name,
      food,
      amount: "100",
      unit: "g",
      custom: false,
      macros: { calories: "", protein: "", carbs: "", fat: "" },
    })));
    setNotice(`Filled ${found.length} food item(s) from "${mealName}". Check portions, then save.`);
  }

  function toggleCustomMacros(id: string) {
    setItems((previous) => previous.map((item) => {
      if (item.id !== id) return item;
      if (item.custom) {
        return item.food ? { ...item, custom: false } : item;
      }
      const macros = mealItemMacros(item);
      return {
        ...item,
        custom: true,
        macros: {
          calories: String(Math.round(macros.calories)),
          protein: String(Math.round(macros.protein * 10) / 10),
          carbs: String(Math.round(macros.carbs * 10) / 10),
          fat: String(Math.round(macros.fat * 10) / 10),
        },
      };
    }));
  }

  async function handlePhotoFile(file: File) {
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
      const recipeMatch = await matchRecipeName(analyzed.name);
      const matchedName = recipeMatch && recipeMatch.score >= 0.3 ? recipeMatch.recipe_name : analyzed.name;
      setForm({ name: matchedName });
      setItems(await mealItemDraftsFromAnalysis(analyzed.items));
      setNotice(recipeMatch && recipeMatch.score >= 0.3
        ? `Matched to recipe "${recipeMatch.recipe_name}". Check each food item and portion, then save.`
        : "AI estimate added. Check each food item and portion, then save.");
    } catch (photoError) {
      setError(photoError instanceof Error ? photoError.message : "Could not analyze this photo.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    input.value = "";
    await handlePhotoFile(file);
  }

  async function takePhoto() {
    if (!Capacitor.isNativePlatform()) return;
    setError("");
    setNotice("");
    try {
      const photo = await CapacitorCamera.getPhoto({
        quality: 90,
        allowEditing: false,
        resultType: CameraResultType.Uri,
        source: CameraSource.Camera,
      });
      if (!photo.webPath) return;
      const blob = await (await fetch(photo.webPath)).blob();
      const file = new File([blob], `meal-${Date.now()}.jpg`, { type: blob.type || "image/jpeg" });
      await handlePhotoFile(file);
    } catch {
      setError("Could not capture the photo. Please try again or upload one instead.");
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
    const namedItems = items.filter((item) => item.name.trim());
    const totalValues = [totals.calories, totals.protein, totals.carbs, totals.fat].map(Number);
    if (!form.name.trim() || !namedItems.length) {
      setError("Enter a meal name and at least one food item."); return;
    }
    for (const item of namedItems) {
      if (!item.custom && item.food) {
        const amount = Number(item.amount);
        if (!Number.isFinite(amount) || amount <= 0) {
          setError(`Enter a portion size for ${item.food.recipe_name}.`); return;
        }
      } else {
        for (const value of Object.values(item.macros)) {
          if (value.trim() !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
            setError(`Macro values for ${item.name.trim()} must be non-negative numbers.`); return;
          }
        }
      }
    }
    if (totalValues.some((value) => !Number.isFinite(value) || value < 0)) {
      setError("Meal totals must be non-negative numbers."); return;
    }
    const records: MealItemRecord[] = namedItems.map((item) => {
      const macros = mealItemMacros(item);
      return {
        name: item.food && !item.custom ? item.food.recipe_name : item.name.trim(),
        grams: Math.round(mealItemGrams(item) * 10) / 10,
        calories: Math.round(macros.calories * 10) / 10,
        protein: Math.round(macros.protein * 10) / 10,
        carbs: Math.round(macros.carbs * 10) / 10,
        fat: Math.round(macros.fat * 10) / 10,
      };
    });
    setSaving(true); setError("");
    try {
      await onSave({
        name: form.name.trim(),
        calories: totalValues[0],
        protein: totalValues[1],
        carbs: totalValues[2],
        fat: totalValues[3],
        items: records,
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
    <p className="modal-intro">Name your meal, add each food with its portion, or upload a photo for an AI estimate.</p>
    <form onSubmit={submit}>
      {plan === "free" ? <div className="meal-photo-locked">
        <span className="photo-prompt-icon"><Camera size={17} /></span>
        <span><strong>Photo estimates are a Pro feature</strong><small>Upgrade to Pro or Max in Profile &amp; progress to analyze meal photos.</small></span>
      </div> : <div className="meal-photo-tool">
        <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" className="visually-hidden" onChange={selectPhoto} />
        {photoPreview && <img className="meal-photo-preview" src={photoPreview} alt="Selected meal for nutrition estimate" />}
        <div className="meal-photo-copy">
          <span className="photo-prompt-icon"><Camera size={17} /></span>
          <span><strong>Estimate from a photo</strong><small>AI lists the foods and portions for you to review.</small></span>
        </div>
        <button type="button" className="button button-outline meal-photo-button" onClick={() => photoInput.current?.click()} disabled={analyzing || saving}>
          <Upload size={15} /> {analyzing ? "Analyzing..." : photoPreview ? "Choose another photo" : "Upload photo"}
        </button>
        {Capacitor.isNativePlatform() && <button type="button" className="button button-outline meal-photo-button" onClick={() => void takePhoto()} disabled={analyzing || saving}>
          <Camera size={15} /> Take photo
        </button>}
      </div>}
      {notice && <div className="auth-notice" role="status">{notice}</div>}
      <label className="form-label">Meal name
        <FoodSearchInput
          heading="Recipe suggestions"
          locked={plan === "free"}
          placeholder="e.g. Sunday lunch"
          value={form.name}
          onChange={(name) => setForm({ name })}
          onSelect={(food) => {
            setForm({ name: food.recipe_name });
            void fillItemsFromMealName(food.recipe_name);
          }}
        />
        {plan !== "free" && form.name.trim() && <button type="button" className="text-button meal-fill-button" onClick={() => void fillItemsFromMealName(form.name)}><Search size={13} /> Find matching foods</button>}
      </label>
      <div className="meal-items">
        <div className="meal-items-heading"><span className="section-kicker">FOOD ITEMS</span><button type="button" className="text-button" onClick={() => setItems((previous) => [...previous, newMealItemDraft()])}><Plus size={14} /> Add food</button></div>
        {items.map((item, index) => <MealItemRow
          key={item.id}
          index={index}
          item={item}
          onChange={(patch) => updateItem(item.id, patch)}
          onPickFood={(food) => pickFoodForItem(item.id, food)}
          onToggleCustom={() => toggleCustomMacros(item.id)}
          locked={plan === "free"}
          onRemove={() => setItems((previous) => previous.length > 1 ? previous.filter((entry) => entry.id !== item.id) : previous)}
        />)}
      </div>
      <div className="meal-totals">
        <div className="section-kicker">MEAL TOTAL · EDITABLE</div>
        <label className="form-label">Calories <span className="input-unit">kcal</span><input type="number" min="0" step="any" placeholder="0" value={totals.calories} onChange={(event) => setTotals({ ...totals, calories: event.target.value })} /></label>
        <div className="form-macro-grid">
          {(["protein", "carbs", "fat"] as const).map((field) => <label className="form-label" key={field}>{field[0].toUpperCase() + field.slice(1)} <span className="input-unit">g</span><input type="number" min="0" step="any" placeholder="0" value={totals[field]} onChange={(event) => setTotals({ ...totals, [field]: event.target.value })} /></label>)}
        </div>
      </div>
      <div className="retention-hint"><Clock3 size={14} /> Meal logs and photos are automatically deleted after 3 days. Indian food database values are per 100 g; bowl portions use each food's bowl weight when known.</div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-outline" onClick={close} disabled={analyzing || saving}>Cancel</button><button type="submit" className="button button-dark" disabled={saving || analyzing}>{saving ? "Saving..." : "Save meal"}</button></div>
    </form>
  </Modal>;
}

const BOWL_FALLBACK_GRAMS = 150;

type MealItemDraft = {
  id: string;
  name: string;
  food: FoodItem | null;
  amount: string;
  unit: "g" | "bowl";
  custom: boolean;
  macros: { calories: string; protein: string; carbs: string; fat: string };
};

function newMealItemDraft(): MealItemDraft {
  return {
    id: crypto.randomUUID(),
    name: "",
    food: null,
    amount: "100",
    unit: "g",
    custom: true,
    macros: { calories: "", protein: "", carbs: "", fat: "" },
  };
}

function mealItemGrams(item: MealItemDraft): number {
  const amount = Number(item.amount);
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const bowlGrams = item.food?.bowl_g ?? BOWL_FALLBACK_GRAMS;
  return item.unit === "bowl" ? amount * bowlGrams : amount;
}

function mealItemMacros(item: MealItemDraft): { calories: number; protein: number; carbs: number; fat: number } {
  if (item.custom || !item.food) {
    return {
      calories: Number(item.macros.calories) || 0,
      protein: Number(item.macros.protein) || 0,
      carbs: Number(item.macros.carbs) || 0,
      fat: Number(item.macros.fat) || 0,
    };
  }
  const scale = mealItemGrams(item) / 100;
  return {
    calories: Number(item.food.energy_kcal) * scale,
    protein: Number(item.food.protein_g) * scale,
    carbs: Number(item.food.carb_g) * scale,
    fat: Number(item.food.fat_g) * scale,
  };
}

const FOOD_ITEM_COLUMNS = "food_code,recipe_name,energy_kcal,protein_g,carb_g,fat_g,bowl_g";
const INGREDIENT_COLUMNS = "item_code,item_name,energy_kcal,protein_g,carb_g,fat_g,bowl_g";

type FoodSource = "recipe" | "ingredient";

function escapeFoodPattern(query: string): string {
  return query.trim().replace(/[%_\\]/g, "");
}

function normalizeIngredient(row: Record<string, unknown>): FoodItem {
  return {
    food_code: String(row.item_code ?? ""),
    recipe_name: String(row.item_name ?? ""),
    energy_kcal: Number(row.energy_kcal) || 0,
    protein_g: Number(row.protein_g) || 0,
    carb_g: Number(row.carb_g) || 0,
    fat_g: Number(row.fat_g) || 0,
    bowl_g: row.bowl_g == null ? null : Number(row.bowl_g),
  };
}

async function searchFoodItems(query: string, limit = 6, source: FoodSource = "recipe"): Promise<FoodItem[]> {
  if (!supabase) return [];
  const pattern = escapeFoodPattern(query);
  if (pattern.length < 2) return [];
  const nameColumn = source === "recipe" ? "recipe_name" : "item_name";
  const { data, error } = await supabase.from(source === "recipe" ? "food_items" : "food_ingredients")
    .select(source === "recipe" ? FOOD_ITEM_COLUMNS : INGREDIENT_COLUMNS)
    .ilike(nameColumn, `%${pattern}%`)
    .order(nameColumn)
    .limit(limit);
  if (error) return [];
  const rows = (data ?? []) as Record<string, unknown>[];
  return source === "recipe" ? rows as unknown as FoodItem[] : rows.map(normalizeIngredient);
}

async function matchFoodItem(query: string): Promise<FoodItem | null> {
  if (!supabase || !query.trim()) return null;
  const { data, error } = await supabase.rpc("match_ingredient", { query: query.trim().slice(0, 200) });
  if (error || !Array.isArray(data) || !data.length) return null;
  return normalizeIngredient(data[0] as Record<string, unknown>);
}

async function matchRecipeName(query: string): Promise<{ recipe_name: string; score: number } | null> {
  if (!supabase || !query.trim()) return null;
  const { data, error } = await supabase.rpc("match_recipe", { query: query.trim().slice(0, 200) });
  if (error || !Array.isArray(data) || !data.length) return null;
  const row = data[0] as { recipe_name: string; score: number };
  return { recipe_name: row.recipe_name, score: Number(row.score) };
}

async function mealItemDraftsFromAnalysis(aiItems: AnalyzedMealItem[]): Promise<MealItemDraft[]> {
  const drafts: MealItemDraft[] = [];
  for (const aiItem of aiItems.slice(0, 12)) {
    const grams = Math.round(Number(aiItem.grams));
    const portion = String(Number.isFinite(grams) && grams > 0 ? grams : 100);
    const food = await matchFoodItem(aiItem.name);
    if (food) {
      drafts.push({
        id: crypto.randomUUID(),
        name: food.recipe_name,
        food,
        amount: portion,
        unit: "g",
        custom: false,
        macros: { calories: "", protein: "", carbs: "", fat: "" },
      });
    } else {
      drafts.push({
        id: crypto.randomUUID(),
        name: aiItem.name,
        food: null,
        amount: portion,
        unit: "g",
        custom: true,
        macros: {
          calories: String(Math.round(Number(aiItem.calories) || 0)),
          protein: String(Math.round(Number(aiItem.protein) * 10) / 10 || 0),
          carbs: String(Math.round(Number(aiItem.carbs) * 10) / 10 || 0),
          fat: String(Math.round(Number(aiItem.fat) * 10) / 10 || 0),
        },
      });
    }
  }
  return drafts.length ? drafts : [newMealItemDraft()];
}

function FoodSearchInput({ value, onChange, onSelect, placeholder, heading, source = "recipe", locked = false }: {
  value: string;
  onChange: (value: string) => void;
  onSelect: (food: FoodItem) => void;
  placeholder?: string;
  heading?: string;
  source?: FoodSource;
  locked?: boolean;
}) {
  const [matches, setMatches] = useState<FoodItem[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const query = value.trim();
    if (!supabase || locked || query.length < 2) {
      setMatches([]);
      return;
    }
    timer.current = setTimeout(() => {
      void searchFoodItems(query, 6, source).then(setMatches);
    }, 250);
  }, [value, source, locked]);

  return <span className="food-name-field">
    <input
      placeholder={placeholder}
      value={value}
      onChange={(event) => { onChange(event.target.value); setOpen(true); }}
      onFocus={() => setOpen(true)}
      onBlur={() => window.setTimeout(() => setOpen(false), 150)}
      onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
    />
    {locked && <span className="food-search-lock" title="Food suggestions require a Pro or Max plan"><Lock size={11} /> Pro</span>}
    {open && matches.length > 0 && <span className="food-suggest" role="listbox" aria-label="Food database suggestions">
      <span className="food-suggest-head">{heading ?? "Indian food database · per 100 g"}</span>
      {matches.map((food) => <button
        type="button"
        role="option"
        aria-selected="false"
        className="food-suggest-item"
        key={food.food_code}
        onMouseDown={(event) => { event.preventDefault(); onSelect(food); setOpen(false); }}
      >
        <strong>{food.recipe_name}</strong>
        <span>{Math.round(Number(food.energy_kcal))} kcal · P {Math.round(Number(food.protein_g) * 10) / 10}g · C {Math.round(Number(food.carb_g) * 10) / 10}g · F {Math.round(Number(food.fat_g) * 10) / 10}g{food.bowl_g ? ` · bowl ≈${Math.round(Number(food.bowl_g))} g` : ""}</span>
      </button>)}
    </span>}
  </span>;
}

function MealItemRow({ index, item, onChange, onPickFood, onToggleCustom, onRemove, locked }: {
  index: number;
  item: MealItemDraft;
  onChange: (patch: Partial<MealItemDraft>) => void;
  onPickFood: (food: FoodItem) => void;
  onToggleCustom: () => void;
  onRemove: () => void;
  locked?: boolean;
}) {
  const macros = mealItemMacros(item);
  const grams = mealItemGrams(item);
  const usesDatabase = !item.custom && Boolean(item.food);
  return <div className="meal-item">
    <div className="meal-item-top">
      <span className="meal-item-number">{index + 1}</span>
      <FoodSearchInput
        source="ingredient"
        heading="IFCT ingredients · per 100 g"
        locked={locked}
        value={item.name}
        placeholder="Food item name (e.g. Dal, Roti, Paneer)"
        onChange={(name) => onChange({ name })}
        onSelect={onPickFood}
      />
      <button type="button" className="meal-item-remove" aria-label={`Remove food item ${index + 1}`} onClick={onRemove}><X size={14} /></button>
    </div>
    <div className="meal-item-controls">
      <label className="meal-item-portion">Portion
        <span className="meal-item-portion-fields">
          <input type="number" min="0" step="any" value={item.amount} onChange={(event) => onChange({ amount: event.target.value })} aria-label="Portion size" />
          <select value={item.unit} onChange={(event) => onChange({ unit: event.target.value === "bowl" ? "bowl" : "g" })} aria-label="Portion unit">
            <option value="g">g</option>
            <option value="bowl">bowl{item.food?.bowl_g ? ` (≈${Math.round(Number(item.food.bowl_g))} g)` : ` (≈${BOWL_FALLBACK_GRAMS} g)`}</option>
          </select>
        </span>
      </label>
      <button
        type="button"
        className="meal-item-custom-toggle"
        disabled={item.custom && !item.food}
        title={item.custom && !item.food ? "Pick a food above to auto-calculate, or enter macros manually" : undefined}
        onClick={onToggleCustom}
      >{usesDatabase ? "Edit macros" : "Use food values"}</button>
    </div>
    {usesDatabase && <div className="meal-item-macros">
      ≈ {Math.round(macros.calories)} kcal · P {Math.round(macros.protein * 10) / 10}g · C {Math.round(macros.carbs * 10) / 10}g · F {Math.round(macros.fat * 10) / 10}g
      <small> for {Math.round(grams).toLocaleString()} g{item.unit === "bowl" ? ` (${item.amount} bowl${Number(item.amount) === 1 ? "" : "s"})` : ""}</small>
    </div>}
    {(item.custom || !item.food) && <div className="meal-item-custom-macros">
      {([
        ["calories", "kcal"],
        ["protein", "g"],
        ["carbs", "g"],
        ["fat", "g"],
      ] as const).map(([field, unit]) => <label className="form-label" key={field}>{field === "calories" ? "kcal" : field[0].toUpperCase() + field.slice(1)} <span className="input-unit">{unit}</span>
        <input type="number" min="0" step="any" placeholder="0" value={item.macros[field]} onChange={(event) => onChange({ macros: { ...item.macros, [field]: event.target.value } })} />
      </label>)}
      <small className="meal-item-custom-note">Manual totals for this portion{item.unit === "bowl" ? ` (≈${Math.round(grams).toLocaleString()} g)` : ` (${Math.round(grams).toLocaleString()} g)`}.</small>
    </div>}
  </div>;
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

function AdminAuthPage({ configured }: { configured: boolean }) {
  const [registering, setRegistering] = useState(false);
  const [fullName, setFullName] = useState("");
  const [credential, setCredential] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) {
      setError("Add your Supabase URL and publishable key to .env.local, then restart the app.");
      return;
    }
    if (registering && (!fullName.trim() || !credential.trim())) {
      setError("Enter your full name and professional credential for owner review.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = registering
        ? await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              username: fullName.trim(),
              request_dietitian: true,
              dietitian_full_name: fullName.trim(),
              dietitian_credential: credential.trim(),
            },
          },
        })
        : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (registering && !result.data.session) {
        setNotice("Application submitted. Confirm your email; dietitian access is enabled only after owner approval.");
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Could not authenticate.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth-screen admin-auth-screen">
    <a className="brand auth-brand" href="/">
      <span className="brand-mark"><ActivityIcon size={21} strokeWidth={2.8} /></span>
      <span>form<span className="brand-light">&fuel</span></span>
    </a>
    <section className="auth-card">
      <div className="auth-icon"><ShieldCheck size={21} /></div>
      <div className="section-kicker">DIETITIAN WORKSPACE</div>
      <h1>{registering ? "Apply for dietitian access." : "Dietitian admin sign in."}</h1>
      <p className="auth-intro">{registering
        ? "Create a separate dietitian account and submit your professional details for owner review."
        : "Sign in with your approved dietitian account, or register for access."}</p>
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        {registering && <>
          <label className="form-label">Full name<input type="text" required minLength={2} maxLength={100} autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Your professional name" /></label>
          <label className="form-label">Professional credential or registration detail<textarea required minLength={2} maxLength={300} rows={3} value={credential} onChange={(event) => setCredential(event.target.value)} placeholder="For owner verification" /></label>
        </>}
        <label className="form-label">Email address<input type="email" autoFocus required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
        <label className="form-label">Password<input type="password" minLength={6} required autoComplete={registering ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" /></label>
        {error && <div className="form-error" role="alert">{error}</div>}
        {notice && <div className="auth-notice" role="status">{notice}</div>}
        {!configured && <div className="retention-hint"><CircleHelp size={14} /> Supabase isn’t configured yet. Add your project URL and publishable key to .env.local.</div>}
        <button type="submit" className="button button-dark auth-submit" disabled={busy}>{busy ? "Please wait..." : registering ? "Submit application" : "Sign in"} <ArrowRight size={15} /></button>
      </form>
      <div className="auth-switch">
        <span>{registering ? "Already registered?" : "Need dietitian access?"}</span>
        <button type="button" className="text-button" onClick={() => { setRegistering(!registering); setError(""); setNotice(""); }}>{registering ? "Sign in" : "Register"}</button>
      </div>
      <div className="auth-admin-link"><a href="/">Return to user sign in</a></div>
      <div className="auth-retention"><ShieldCheck size={14} /> Admin access requires owner approval.</div>
    </section>
  </main>;
}

function AdminRoutePage({ roles, application, applications, clients, portalLoading, portalError, adminLoading, adminError, onRequestAccess, onDecide, onSaveGoals, onReview, onOwnerClaimed, onSignOut, toast, onDismissToast }: {
  roles: PortalRole[];
  application: DietitianApplication | null;
  applications: DietitianApplicationRow[];
  clients: SharedClient[];
  portalLoading: boolean;
  portalError: string;
  adminLoading: boolean;
  adminError: string;
  onRequestAccess: (fullName: string, credential: string) => Promise<boolean>;
  onDecide: (userId: string, approve: boolean) => Promise<boolean>;
  onSaveGoals: (userId: string, goals: Goals) => Promise<boolean>;
  onReview: (userId: string, reviewDate: string, approve: boolean, remark: string) => Promise<boolean>;
  onOwnerClaimed: () => void;
  onSignOut: () => void;
  toast: string;
  onDismissToast: () => void;
}) {
  const hasAdminRole = roles.includes("owner") || roles.includes("dietitian");
  const [ownerSetupAvailable, setOwnerSetupAvailable] = useState(false);
  const [claimingOwner, setClaimingOwner] = useState(false);
  const [claimError, setClaimError] = useState("");

  useEffect(() => {
    if (!supabase || hasAdminRole) return;
    let active = true;
    void supabase.rpc("owner_setup_available").then(({ data, error }) => {
      if (active && !error && data === true) setOwnerSetupAvailable(true);
    });
    return () => { active = false; };
  }, [hasAdminRole]);

  async function claimOwner() {
    if (!supabase) return;
    setClaimingOwner(true);
    setClaimError("");
    try {
      const { error } = await supabase.rpc("claim_first_owner");
      if (error) throw new Error(error.message);
      setOwnerSetupAvailable(false);
      onOwnerClaimed();
    } catch (error) {
      setClaimError(error instanceof Error ? error.message : "Could not activate owner access.");
    } finally {
      setClaimingOwner(false);
    }
  }
  return <main className="admin-route-screen">
    <header className="admin-route-header">
      <a className="brand" href="/">
        <span className="brand-mark"><ActivityIcon size={21} strokeWidth={2.8} /></span>
        <span>form<span className="brand-light">&fuel</span></span>
      </a>
      <div className="admin-route-actions">
        <a className="button button-outline" href="/">User app</a>
        <button className="button button-outline" onClick={() => void onSignOut()}><LogOut size={14} /> Sign out</button>
      </div>
    </header>
    <div className="admin-route-content">
      {!portalLoading && !portalError && !hasAdminRole && ownerSetupAvailable && <section className="card admin-owner-setup">
        <div className="auth-icon"><ShieldCheck size={21} /></div>
        <div className="section-kicker">FIRST-TIME SETUP</div>
        <h1>No owner account exists yet</h1>
        <p>This is the first dietitian portal setup. Claim owner access for this account to review and approve dietitian applications — including your own pending application below.</p>
        {claimError && <div className="form-error" role="alert">{claimError}</div>}
        <button type="button" className="button button-dark auth-submit" disabled={claimingOwner} onClick={() => void claimOwner()}>
          {claimingOwner ? "Activating..." : "Make this account the owner"} <ArrowRight size={15} />
        </button>
      </section>}
      {portalLoading ? <div className="card portal-empty">Checking admin access...</div>
        : portalError ? <div className="form-error" role="alert">Could not verify admin access: {portalError}. If the portal tables are missing, run the dietitian portal migration in Supabase.</div>
          : hasAdminRole ? <DietitianPortalPage
            roles={roles}
            applications={applications}
            clients={clients}
            loading={adminLoading}
            error={adminError}
            onDecide={onDecide}
            onSaveGoals={onSaveGoals}
            onReview={onReview}
          />
            : application?.application_status === "pending" ? <section className="card admin-application-status">
              <div className="auth-icon"><Clock3 size={21} /></div>
              <div className="section-kicker">APPLICATION STATUS</div>
              <h1>Awaiting owner review</h1>
              <p>Your dietitian application is pending. Admin tools remain unavailable until an owner reviews and approves your professional details.</p>
              <a className="button button-outline" href="/">Go to the user app</a>
            </section>
              : application?.application_status === "approved" ? <section className="card admin-application-status">
                <div className="auth-icon"><ShieldCheck size={21} /></div>
                <div className="section-kicker">APPLICATION STATUS</div>
                <h1>Approved access not detected</h1>
                <p>Your application is approved, but this session does not have the dietitian role. Sign out and sign back in, or contact the owner.</p>
              </section>
                : <AdminApplicationForm wasRejected={application?.application_status === "rejected"} onSubmitApplication={onRequestAccess} />}
    </div>
    {toast && <div className="toast"><span className="toast-check"><Check size={14} /></span>{toast}<button aria-label="Dismiss notification" onClick={onDismissToast}><X size={15} /></button></div>}
  </main>;
}

function AdminApplicationForm({ wasRejected, onSubmitApplication }: {
  wasRejected: boolean;
  onSubmitApplication: (fullName: string, credential: string) => Promise<boolean>;
}) {
  const [fullName, setFullName] = useState("");
  const [credential, setCredential] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!await onSubmitApplication(fullName, credential)) {
        setError("The application could not be submitted. Review the error notification and try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  return <section className="auth-card admin-application-card">
    <div className="auth-icon"><ShieldCheck size={21} /></div>
    <div className="section-kicker">DIETITIAN REGISTRATION</div>
    <h1>{wasRejected ? "Resubmit your application." : "Apply for dietitian access."}</h1>
    <p className="auth-intro">Admin access requires owner approval. Your application does not grant access to users or their health data.</p>
    <form className="auth-form" onSubmit={(event) => void submit(event)}>
      <label className="form-label">Full name<input type="text" required minLength={2} maxLength={100} value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
      <label className="form-label">Professional credential or registration detail<textarea required minLength={2} maxLength={300} rows={3} value={credential} onChange={(event) => setCredential(event.target.value)} /></label>
      {error && <div className="form-error" role="alert">{error}</div>}
      <button type="submit" className="button button-dark auth-submit" disabled={busy}>{busy ? "Submitting..." : "Submit for owner review"} <ArrowRight size={15} /></button>
    </form>
  </section>;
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
      <p className="auth-intro">{signUp
        ? "Create an account to track meals, build healthy habits, and keep your plan in sync."
        : "Sign in to pick up where you left off."}</p>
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
      <div className="auth-admin-link">Dietitian admin? <a href="/admin">Sign in or apply separately</a></div>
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
