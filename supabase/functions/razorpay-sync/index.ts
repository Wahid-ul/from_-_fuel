import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

function respond(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: corsHeaders });
}

// Called by the app after Razorpay checkout completes, to reconcile plan state
// even if the webhook is delayed or not yet configured.
Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return Response.json({ ok: true }, { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const authorization = request.headers.get("Authorization");
  const projectUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const keyId = Deno.env.get("RAZORPAY_KEY_ID");
  const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
  if (!authorization) return respond({ error: "Sign in to verify your subscription." }, 401);
  if (!projectUrl || !anonKey || !serviceKey || !keyId || !keySecret) {
    return respond({ error: "Payments are not configured yet." }, 500);
  }

  const supabase = createClient(projectUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return respond({ error: "Sign in to verify your subscription." }, 401);

  let subscriptionId: unknown;
  try {
    ({ subscriptionId } = await request.json());
  } catch {
    return respond({ error: "Request must include a subscription id." }, 400);
  }
  if (typeof subscriptionId !== "string" || !subscriptionId.startsWith("sub_")) {
    return respond({ error: "Invalid subscription id." }, 400);
  }

  // Ownership check: the subscription must belong to this user.
  const { data: row } = await supabase
    .from("subscriptions")
    .select("id,plan,status")
    .eq("razorpay_subscription_id", subscriptionId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!row) return respond({ error: "Subscription not found for this account." }, 404);

  const auth = btoa(`${keyId}:${keySecret}`);
  const rzpResponse = await fetch(`https://api.razorpay.com/v1/subscriptions/${subscriptionId}`, {
    headers: { Authorization: `Basic ${auth}` },
  });
  const rzpSubscription = await rzpResponse.json();
  if (!rzpResponse.ok) {
    return respond({ error: "Could not verify the subscription with Razorpay." }, 502);
  }

  const rzpStatus = typeof rzpSubscription.status === "string" ? rzpSubscription.status : "";
  const active = rzpStatus === "active" || rzpStatus === "authenticated";
  const serviceClient = createClient(projectUrl, serviceKey);

  await serviceClient.from("subscriptions").update({
    status: active ? "active" : rzpStatus || row.status,
    current_period_end: typeof rzpSubscription.charge_at === "string" ? rzpSubscription.charge_at : null,
    updated_at: new Date().toISOString(),
  }).eq("id", row.id);

  if (active) {
    await serviceClient.from("profiles").update({ plan: row.plan }).eq("id", user.id);
    return respond({ ok: true, plan: row.plan, status: "active" });
  }
  return respond({ ok: true, plan: row.plan, status: rzpStatus || "pending" });
});
