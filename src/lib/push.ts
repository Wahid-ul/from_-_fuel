import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { supabase } from "./supabase";

const registeredUserIds = new Set<string>();

/**
 * Registers this device for FCM push notifications and stores the token
 * in Supabase so server-side events (e.g. dietitian reviews) can reach it.
 * No-op on web or when Supabase isn't configured.
 */
export async function registerPushNotifications(userId: string) {
  if (!Capacitor.isNativePlatform() || !supabase || registeredUserIds.has(userId)) return;
  registeredUserIds.add(userId);

  try {
    let permission = await PushNotifications.checkPermissions();
    if (permission.receive === "prompt" || permission.receive === "prompt-with-rationale") {
      permission = await PushNotifications.requestPermissions();
    }
    if (permission.receive !== "granted") return;

    await PushNotifications.register();
  } catch {
    // Push setup is best-effort; local reminders still work without it.
  }
}

/** Wires FCM token events to Supabase persistence. Call once at app startup. */
export function initPushNotificationHandlers(userIdRef: { current: string | null }) {
  if (!Capacitor.isNativePlatform() || !supabase) return;

  void PushNotifications.addListener("registration", async (token) => {
    const userId = userIdRef.current;
    if (!userId) return;
    await supabase!
      .from("device_push_tokens")
      .upsert(
        { user_id: userId, token: token.value, platform: "android", updated_at: new Date().toISOString() },
        { onConflict: "user_id,token" },
      );
  });

  void PushNotifications.addListener("registrationError", () => {
    // Token registration failed; nothing actionable client-side.
  });
}
