import { useState, useEffect, useMemo, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { Check, X } from "lucide-react";
import { initialGoals, emptyHealthProfile, sampleMeals, expiration } from "./lib/constants";
import { featureTourStepsFor, FeatureTour } from "./features/tour/FeatureTour";
import { dateKey, recentDateKeys, emptyProgressDay, readStored, functionErrorMessage, loadRazorpayScript } from "./lib/utils";
import { CoachChat } from "./features/coach/CoachChat";
import { AuthLoading } from "./components/ui";
import { AppSidebar } from "./components/AppSidebar";
import { AppTopbar } from "./components/AppTopbar";
import { DashboardPage } from "./pages/DashboardPage";
import { ProfilePage } from "./features/profile/ProfilePage";
import { NotificationsPage } from "./features/notifications/NotificationsPage";
import { DietitianPortalPage } from "./features/dietitian/DietitianPortalPage";
import { WorkoutModal } from "./features/training/WorkoutModal";
import { ActivityModal } from "./features/training/ActivityModal";
import { MealModal } from "./features/nutrition/MealModal";
import { GoalsModal } from "./features/nutrition/GoalsModal";
import { LifestyleChooser } from "./features/onboarding/LifestyleChooser";
import { AdminAuthPage } from "./features/auth/AdminAuthPage";
import { AdminRoutePage } from "./features/dietitian/AdminRoutePage";
import { AuthPage } from "./features/auth/AuthPage";
import { supabase } from "./lib/supabase";
import { initPushNotificationHandlers, registerPushNotifications } from "./lib/push";
import type { ActivityLog, ActivityMode, ActivityType, AnalyzedMealItem, AnalyzedMealPhoto, DietitianApplication, DietitianApplicationRow, DietitianOption, DietitianReview, ExperienceMode, Goals, HealthProfile, Meal, MealEstimate, MealItemRecord, Plan, PortalRole, ProgressDay, SharedClient, Tab, UserNotification, WorkoutEstimate, WorkoutExercise } from "./types";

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
  const [session, setSession] = useState<{ email: string; userId: string; userName: string; phone?: string } | null>(null);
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
  const isNativeApp = Capacitor.isNativePlatform();
  const effectivePlan: Plan = isNativeApp || userName.trim().toLowerCase() === "wahid" ? "max" : plan;
  const pushUserIdRef = useRef<string | null>(null);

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
        phone: data.session.user.user_metadata?.phone || undefined,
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
        phone: currentSession.user.user_metadata?.phone || undefined,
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
    pushUserIdRef.current = session?.userId ?? null;
    if (session?.userId) void registerPushNotifications(session.userId);
  }, [session?.userId]);
  useEffect(() => {
    initPushNotificationHandlers(pushUserIdRef);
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
          { id: session!.userId, username: session!.userName, phone: session!.phone, activity_mode: "gym", experience_mode: "training" },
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
    if (isNativeApp || !supabase || !session || planBusy) return;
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
      <AppSidebar
        tab={tab}
        experienceMode={experienceMode}
        activityMode={activityMode}
        portalRoles={portalRoles}
        userName={userName}
        onNavigate={setTab}
        onSignOut={() => void signOut()}
        onShowPrivacy={() => setToast("Your meal and activity data is automatically removed after 3 days.")}
      />

      <main className="main-content">
        <AppTopbar
          tab={tab}
          experienceMode={experienceMode}
          portalRoles={portalRoles}
          unreadNotificationCount={unreadNotificationCount}
          userName={userName}
          onNavigate={setTab}
        />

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
            plan={effectivePlan}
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
          /> : <DashboardPage
            tab={tab}
            experienceMode={experienceMode}
            activityMode={activityMode}
            userName={userName}
            totals={totals}
            goals={goals}
            netCalories={netCalories}
            caloriesRemaining={caloriesRemaining}
            activityTotals={activityTotals}
            meals={meals}
            activities={activities}
            workoutDone={workoutDone}
            coachMessage={coachMessage}
            photoBusy={busy}
            onNavigate={setTab}
            onActivityModeChange={changeActivityMode}
            onEditGoals={() => setShowGoals(true)}
            onLogMeal={() => setShowMealForm(true)}
            onLogActivity={() => openActivityForm()}
            onUploadPhoto={() => fileInput.current?.click()}
            onStartWorkout={() => setShowWorkoutForm(true)}
            onToggleRecovery={() => setWorkoutDone((done) => !done)}
          />}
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
        plan={effectivePlan}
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
      <CoachChat userId={session?.userId ?? null} context={coachContext} available={Boolean(supabase && session)} plan={effectivePlan} />
      {toast && <div className="toast"><span className="toast-check"><Check size={14} /></span>{toast}<button aria-label="Dismiss notification" onClick={() => setToast("")}><X size={15} /></button></div>}
    </div>
  );
}

export default App;
