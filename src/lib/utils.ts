import type { Goals, ProgressDay } from "../types";

export function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function recentDateKeys(): string[] {
  return Array.from({ length: 3 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (2 - index));
    return dateKey(date);
  });
}

export function emptyProgressDay(date: string): ProgressDay {
  return { date, calories: 0, protein: 0, carbs: 0, fat: 0, activityCalories: 0, weightKg: null };
}

export function readStored<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) as T : fallback;
  } catch {
    return fallback;
  }
}

export async function functionErrorMessage(error: unknown, fallback = "Could not analyze this photo."): Promise<string> {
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

export function loadRazorpayScript(): Promise<void> {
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

export function formatProgressDay(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" });
}

export function dailyGoalsMet(day: ProgressDay, goals: Goals): boolean {
  const withinRange = (value: number, target: number) => value >= target * 0.9 && value <= target * 1.1;
  return withinRange(day.calories - day.activityCalories, goals.calories)
    && withinRange(day.protein, goals.protein)
    && withinRange(day.carbs, goals.carbs)
    && withinRange(day.fat, goals.fat);
}

export function avatarInitial(email: string) {
  return email.trim().charAt(0).toUpperCase() || "U";
}
