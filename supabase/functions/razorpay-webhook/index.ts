import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

function respond(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: corsHeaders });
}

async function hmacSha256(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return Array.from(new Uint8Array(signature)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Maps a Razorpay subscription status to our internal status + whether it grants the plan.
function mapStatus(status: string): { status: string; grantsAccess: boolean } {
  switch (status) {
    case "active":
    case "authenticated":
      return { status: "active", grantsAccess: true };
    case "pending":
      return { status: "pending", grantsAccess: false };
    case "halted":
      return { status: "halted", grantsAccess: false };
    case "cancelled":
      return { status: "cancelled", grantsAccess: false };
    case "completed":
      return { status: "completed", grantsAccess: false };
    default:
      return { status: "created", grantsAccess: false };
  }
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const webhookSecret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET");
  const projectUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!webhookSecret || !projectUrl || !serviceKey) {
    return respond({ error: "Webhook is not configured." }, 500);
  }

  const rawBody = await request.text();
  const signature = request.headers.get("X-Razorpay-Signature") ?? "";
  const expected = await hmacSha256(webhookSecret, rawBody);
  if (signature !== expected) return respond({ error: "Invalid signature." }, 401);

  let event: { event?: string; payload?: { subscription?: { entity?: Record<string, unknown> } } };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return respond({ error: "Invalid payload." }, 400);
  }

  const entity = event.payload?.subscription?.entity;
  const subscriptionId = typeof entity?.id === "string" ? entity.id : null;
  if (!subscriptionId) return respond({ ok: true }); // ignore non-subscription events

  const supabase = createClient(projectUrl, serviceKey);
  const { data: row } = await supabase
    .from("subscriptions")
    .select("id,user_id,plan")
    .eq("razorpay_subscription_id", subscriptionId)
    .maybeSingle();
  if (!row) return respond({ ok: true }); // unknown subscription, acknowledge anyway

  const rzpStatus = typeof entity.status === "string" ? entity.status : "";
  const { status, grantsAccess } = mapStatus(rzpStatus);
  const chargeAt = typeof entity.charge_at === "string" ? entity.charge_at : null;

  await supabase.from("subscriptions").update({
    status,
    current_period_end: chargeAt,
    updated_at: new Date().toISOString(),
  }).eq("id", row.id);

  // Only the highest active plan wins if a user somehow has both.
  let finalPlan = "free";
  if (grantsAccess) {
    finalPlan = row.plan;
  } else if (rzpStatus === "cancelled" || rzpStatus === "completed" || rzpStatus === "halted") {
    // Downgrade only if no other active subscription remains.
    const { data: stillActive } = await supabase
      .from("subscriptions")
      .select("plan")
      .eq("user_id", row.user_id)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1);
    finalPlan = stillActive?.[0]?.plan ?? "free";
  } else {
    // Non-terminal status (pending etc.) — keep whatever plan is already set.
    const { data: profile } = await supabase
      .from("profiles")
      .select("plan")
      .eq("id", row.user_id)
      .maybeSingle();
    finalPlan = profile?.plan ?? "free";
  }
  await supabase.from("profiles").update({ plan: finalPlan }).eq("id", row.user_id);

  // Dietitian progress sharing is a Max-only feature — revoke on downgrade.
  if (finalPlan !== "max") {
    await supabase.from("dietitian_assignments").delete().eq("user_id", row.user_id);
  }

  return respond({ ok: true });
});
