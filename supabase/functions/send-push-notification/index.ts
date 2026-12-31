import { createClient } from "npm:@supabase/supabase-js@2";

// Sends an FCM push for a new user_notifications row.
// Invoked by a Supabase Database Webhook on INSERT into public.user_notifications,
// or manually with { "userId": "...", "title": "...", "body": "..." }.
//
// Required secrets:
//   FIREBASE_PROJECT_ID      - Firebase project id
//   FIREBASE_CLIENT_EMAIL    - service account client_email
//   FIREBASE_PRIVATE_KEY     - service account private_key (PEM, \n escaped ok)

const encoder = new TextEncoder();

function base64Url(input: string | ArrayBuffer): string {
  const bytes = typeof input === "string" ? encoder.encode(input) : new Uint8Array(input);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToDer(pem: string): ArrayBuffer {
  const body = pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function getFcmAccessToken(): Promise<string> {
  const projectId = Deno.env.get("FIREBASE_PROJECT_ID");
  const clientEmail = Deno.env.get("FIREBASE_CLIENT_EMAIL");
  const privateKey = Deno.env.get("FIREBASE_PRIVATE_KEY");
  if (!projectId || !clientEmail || !privateKey) throw new Error("Firebase secrets are not configured.");

  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64Url(JSON.stringify({
    iss: clientEmail,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = `${header}.${claims}`;

  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToDer(privateKey.replace(/\\n/g, "\n")),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(unsigned));
  const assertion = `${unsigned}.${base64Url(signature)}`;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${assertion}`,
  });
  const data = await response.json();
  if (!response.ok || typeof data.access_token !== "string") {
    throw new Error(`FCM auth failed: ${JSON.stringify(data)}`);
  }
  return data.access_token;
}

async function sendToToken(accessToken: string, projectId: string, token: string, title: string, body: string) {
  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        message: {
          token,
          notification: { title, body },
          android: { priority: "HIGH" },
        },
      }),
    },
  );
  return { ok: response.ok, status: response.status, body: await response.text() };
}

Deno.serve(async (request: Request) => {
  try {
    return await handleRequest(request);
  } catch (error) {
    console.error("send-push-notification failed:", error);
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
});

async function handleRequest(request: Request): Promise<Response> {
  if (request.method !== "POST") return Response.json({ error: "Method not allowed." }, { status: 405 });

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // Database webhook wraps the row in { type, table, record, ... };
  // manual calls pass { userId, title, body } directly.
  const record = (payload.record ?? payload) as Record<string, unknown>;
  const userId = (record.user_id ?? record.userId) as string | undefined;
  const title = record.title as string | undefined;
  const body = record.body as string | undefined;
  if (!userId || !title || !body) {
    return Response.json({ error: "Payload must include user_id, title and body." }, { status: 400 });
  }

  console.log("push payload:", JSON.stringify({ userId, title, body }));

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const projectId = Deno.env.get("FIREBASE_PROJECT_ID");
  if (!supabaseUrl || !serviceKey || !projectId) {
    return Response.json({ error: "Supabase or Firebase is not configured." }, { status: 500 });
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const { data: tokens, error } = await admin
    .from("device_push_tokens")
    .select("id, token")
    .eq("user_id", userId);
  if (error) {
    console.error("token query failed:", error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
  console.log(`found ${tokens?.length ?? 0} device token(s) for user`);
  if (!tokens?.length) return Response.json({ sent: 0, reason: "no devices registered" });

  const accessToken = await getFcmAccessToken();
  const staleIds: string[] = [];
  let sent = 0;

  for (const row of tokens) {
    const result = await sendToToken(accessToken, projectId, row.token, title, body);
    if (result.ok) {
      sent++;
    } else if (result.status === 404 || result.body.includes("UNREGISTERED") || result.body.includes("INVALID_ARGUMENT")) {
      staleIds.push(row.id);
    }
  }

  if (staleIds.length) {
    await admin.from("device_push_tokens").delete().in("id", staleIds);
  }

  console.log(`push result: sent=${sent} removed=${staleIds.length}`);
  return Response.json({ sent, removed: staleIds.length });
}
