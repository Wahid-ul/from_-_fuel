import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

export type MealReminderKey = "breakfast" | "lunch" | "snacks" | "dinner";

export interface MealReminder {
  enabled: boolean;
  time: string;
}

export interface MealReminderSettings {
  enabled: boolean;
  meals: Record<MealReminderKey, MealReminder>;
}

export const MEAL_REMINDER_META: Record<MealReminderKey, { label: string; prompt: string; notificationId: number }> = {
  breakfast: { label: "Breakfast", prompt: "Time for breakfast — log your first meal", notificationId: 4101 },
  lunch: { label: "Lunch", prompt: "Lunch time — don't forget to log it", notificationId: 4102 },
  snacks: { label: "Snacks", prompt: "Snack check-in — log what you ate", notificationId: 4103 },
  dinner: { label: "Dinner", prompt: "Dinner time — wrap up your day's meals", notificationId: 4104 },
};

const STORAGE_KEY = "formfuel.mealReminders";
const CHANNEL_ID = "meal-reminders";

export const DEFAULT_REMINDER_SETTINGS: MealReminderSettings = {
  enabled: false,
  meals: {
    breakfast: { enabled: true, time: "08:00" },
    lunch: { enabled: true, time: "13:00" },
    snacks: { enabled: true, time: "17:00" },
    dinner: { enabled: true, time: "20:00" },
  },
};

export function loadReminderSettings(): MealReminderSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_REMINDER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<MealReminderSettings>;
    return {
      enabled: Boolean(parsed.enabled),
      meals: { ...DEFAULT_REMINDER_SETTINGS.meals, ...(parsed.meals ?? {}) },
    };
  } catch {
    return DEFAULT_REMINDER_SETTINGS;
  }
}

export function saveReminderSettings(settings: MealReminderSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

export function remindersSupported(): boolean {
  return Capacitor.isNativePlatform();
}

async function ensureChannel() {
  await LocalNotifications.createChannel({
    id: CHANNEL_ID,
    name: "Meal reminders",
    description: "Reminders to log your meals",
    importance: 4,
    visibility: 1,
  });
}

async function cancelScheduled() {
  const pending = await LocalNotifications.getPending();
  const ours = pending.notifications.filter((n) =>
    Object.values(MEAL_REMINDER_META).some((meta) => meta.notificationId === n.id),
  );
  if (ours.length) {
    await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
  }
}

/**
 * Applies reminder settings to the OS scheduler.
 * Returns true when scheduling succeeded (or there was nothing to do on web).
 */
export async function applyReminderSettings(settings: MealReminderSettings): Promise<boolean> {
  if (!remindersSupported()) return true;

  await cancelScheduled();
  if (!settings.enabled) return true;

  const permission = await LocalNotifications.requestPermissions();
  if (permission.display !== "granted") return false;

  await ensureChannel();

  const notifications = (Object.keys(MEAL_REMINDER_META) as MealReminderKey[])
    .filter((key) => settings.meals[key].enabled)
    .map((key) => {
      const meta = MEAL_REMINDER_META[key];
      const [hour, minute] = settings.meals[key].time.split(":").map(Number);
      return {
        id: meta.notificationId,
        title: meta.label,
        body: meta.prompt,
        channelId: CHANNEL_ID,
        smallIcon: "ic_stat_formfuel",
        iconColor: "#4b7046",
        schedule: {
          on: { hour: Number.isFinite(hour) ? hour : 8, minute: Number.isFinite(minute) ? minute : 0 },
          repeats: true,
          allowWhileIdle: true,
        },
      };
    });

  if (!notifications.length) return true;
  await LocalNotifications.schedule({ notifications });
  return true;
}
