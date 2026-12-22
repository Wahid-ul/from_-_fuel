

export type MealItemRecord = {
  name: string;
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

export type Meal = {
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

export type Goals = { calories: number; protein: number; carbs: number; fat: number };

export type ActivityMode = "gym" | "rest";

export type ExperienceMode = "training" | "everyday";

export type ActivityType = "walking" | "cycling" | "running" | "strength" | "yoga" | "chores" | "stairs" | "dancing" | "other";

export type ActivityLog = {
  id: string;
  activityType: ActivityType;
  durationMinutes: number;
  caloriesBurned: number;
  workoutDetails?: WorkoutDetails;
  time: string;
  expiresAt: number;
};

export type WorkoutExercise = {
  name: string;
  sets: number;
  reps: number;
  weightKg: number;
  durationMinutes: number;
};

export type WorkoutDetails = { exercises: WorkoutExercise[] };

export type WorkoutEstimate = { caloriesBurned: number; note: string };

export type AnalyzedMealItem = MealItemRecord;

export type MealEstimate = Pick<Meal, "name" | "calories" | "protein" | "carbs" | "fat">;

export type AnalyzedMealPhoto = MealEstimate & { items: AnalyzedMealItem[]; photoPath: string };

export type Tab = "overview" | "nutrition" | "training" | "profile" | "notifications" | "dietitian";

export type PortalRole = "owner" | "dietitian";

export type DietitianApplication = {
  application_status: "pending" | "approved" | "rejected";
  full_name: string;
  credential: string;
  submitted_at: string;
};

export type DietitianOption = { user_id: string; display_name: string };

export type DietitianReview = {
  review_date: string;
  status: "approved" | "needs_attention";
  goals_met: boolean;
  remark: string | null;
};

export type SharedClient = {
  userId: string;
  username: string;
  profile: HealthProfile;
  goals: Goals;
  progressDays: ProgressDay[];
  reviews: DietitianReview[];
};

export type DietitianApplicationRow = {
  user_id: string;
  email: string;
  full_name: string;
  credential: string;
  submitted_at: string;
};

export type UserNotification = {
  id: string;
  notification_type: "goal_update" | "dietitian_review" | "dietitian_application";
  title: string;
  body: string;
  created_at: string;
  expires_at: string;
  read_at: string | null;
};

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type FoodItem = {
  food_code: string;
  recipe_name: string;
  energy_kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
  bowl_g: number | null;
};

export type Plan = "free" | "pro" | "max";

export type HealthProfile = {
  fullName: string;
  dateOfBirth: string;
  heightCm: number | null;
  weightKg: number | null;
  activityLevel: string;
  fitnessGoal: string;
};

export type ProgressDay = {
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  activityCalories: number;
  weightKg: number | null;
};

export type FeatureTourStep = { target: string; title: string; description: string };

export type FeatureTourPosition = {
  top: number;
  left: number;
  arrowLeft: number;
  side: "above" | "below";
  spotlight: { top: number; left: number; width: number; height: number } | null;
};

export type WorkoutExerciseDraft = {
  name: string;
  sets: string;
  reps: string;
  weightKg: string;
  durationMinutes: string;
};

export type MealItemDraft = {
  id: string;
  name: string;
  food: FoodItem | null;
  amount: string;
  unit: "g" | "bowl";
  custom: boolean;
  macros: { calories: string; protein: string; carbs: string; fat: string };
};

export type FoodSource = "recipe" | "ingredient";
