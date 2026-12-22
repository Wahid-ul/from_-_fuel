import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

function respond(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: corsHeaders });
}

const PLANS: Record<string, { amount: number; envKey: string }> = {
  pro: { amount: 20000, envKey: "RAZORPAY_PLAN_PRO_ID" }, // ₹200 in paise
  max: { amount: 50000, envKey: "RAZORPAY_PLAN_MAX_ID" }, // ₹500 in paise
};

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return Response.json({ ok: true }, { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const authorization = request.headers.get("Authorization");
  const projectUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const keyId = Deno.env.get("RAZORPAY_KEY_ID");
  const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
  if (!authorization) return respond({ error: "Sign in to subscribe." }, 401);
  if (!projectUrl || !anonKey || !keyId || !keySecret) {
    return respond({ error: "Payments are not configured yet. Contact the administrator." }, 500);
  }

  const supabase = createClient(projectUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return respond({ error: "Sign in to subscribe." }, 401);

  let plan: unknown;
  try {
    ({ plan } = await request.json());
  } catch {
    return respond({ error: "Request must include a plan." }, 400);
  }
  const planConfig = typeof plan === "string" ? PLANS[plan] : undefined;
  if (!planConfig) return respond({ error: "Unknown plan. Choose pro or max." }, 400);

  const planId = Deno.env.get(planConfig.envKey);
  if (!planId) {
    return respond({ error: `The ${plan} plan is not configured in Razorpay yet.` }, 500);
  }

  // Block duplicate active subscriptions for the same plan.
  const { data: existing } = await supabase
    .from("subscriptions")
    .select("id,status,plan")
    .eq("user_id", user.id)
    .in("status", ["created", "authenticated", "active", "pending"])
    .maybeSingle();
  if (existing && existing.plan === plan) {
    return respond({ error: `You already have an active ${plan} subscription.` }, 409);
  }

  const auth = btoa(`${keyId}:${keySecret}`);
  const razorpayResponse = await fetch("https://api.razorpay.com/v1/subscriptions", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      plan_id: planId,
      total_count: 1200, // billing continues monthly until cancelled
      customer_notify: 1,
      notes: { supabase_user_id: user.id, plan },
    }),
  });
  const subscription = await razorpayResponse.json();
  if (!razorpayResponse.ok) {
    console.error("Razorpay subscription create failed:", razorpayResponse.status, subscription);
    return respond({ error: "Could not start the subscription. Please try again." }, 502);
  }

  // Record the pending subscription so webhook/sync can reconcile it.
  const serviceClient = createClient(projectUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? anonKey);
  const { error: insertError } = await serviceClient.from("subscriptions").upsert({
    user_id: user.id,
    plan,
    status: "created",
    razorpay_subscription_id: subscription.id,
    razorpay_customer_id: subscription.customer_id ?? null,
  }, { onConflict: "razorpay_subscription_id" });
  if (insertError) console.error("Could not record pending subscription:", insertError.message);

  return respond({
    keyId,
    subscriptionId: subscription.id,
    plan,
    amount: planConfig.amount,
    name: "Form & Fuel",
    description: `${plan === "pro" ? "Pro" : "Max"} plan - billed monthly`,
  });
});
