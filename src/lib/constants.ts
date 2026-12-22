import type { ActivityType, Goals, HealthProfile, Meal } from "../types";

export const initialGoals: Goals = { calories: 2100, protein: 145, carbs: 220, fat: 65 };

export const emptyHealthProfile: HealthProfile = {
  fullName: "",
  dateOfBirth: "",
  heightCm: null,
  weightKg: null,
  activityLevel: "",
  fitnessGoal: "",
};

export const activityOptions: Array<{ value: ActivityType; label: string; met: number }> = [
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

export const sampleMeals: Meal[] = [
  { id: "sample-1", name: "Greek yogurt & berries", time: "8:15 AM", calories: 320, protein: 24, carbs: 38, fat: 8, expiresAt: Date.now() + 86400000 },
  { id: "sample-2", name: "Chicken quinoa bowl", time: "12:40 PM", calories: 540, protein: 42, carbs: 58, fat: 16, expiresAt: Date.now() + 86400000 },
  { id: "sample-3", name: "Protein shake", time: "3:20 PM", calories: 180, protein: 30, carbs: 8, fat: 3, expiresAt: Date.now() + 86400000 },
];

export const expiration = 3 * 24 * 60 * 60 * 1000;
