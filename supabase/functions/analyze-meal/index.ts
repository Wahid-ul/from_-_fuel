import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

function respond(body: Record<string, unknown>, status = 200) {
  return Response.json(body, {
    status,
    headers: corsHeaders,
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return Response.json({ ok: true }, { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const authorization = request.headers.get("Authorization");
  const projectUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const openAiKey = Deno.env.get("OPENAI_API_KEY");
  if (!authorization) return respond({ error: "Sign in before analyzing a meal photo." }, 401);
  if (!projectUrl || !anonKey || !openAiKey) {
    return respond({ error: "Meal analysis is not configured. Contact the project administrator." }, 500);
  }

  const supabase = createClient(projectUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return respond({ error: "Sign in before analyzing a meal photo." }, 401);

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.plan !== "pro" && profile?.plan !== "max") {
    return respond({ error: "Meal photo analysis requires a Pro or Max plan.", code: "plan_required" }, 402);
  }

  let imagePath: unknown;
  try {
    ({ imagePath } = await request.json());
  } catch {
    return respond({ error: "Request must include an image path." }, 400);
  }
  if (
    typeof imagePath !== "string" ||
    !imagePath.startsWith(`${user.id}/`) ||
    imagePath.includes("..") ||
    imagePath.length > 255
  ) {
    return respond({ error: "Invalid meal photo path." }, 400);
  }

  const { data: signedImage, error: signedUrlError } = await supabase.storage
    .from("meal-photos")
    .createSignedUrl(imagePath, 60);
  if (signedUrlError) return respond({ error: "Could not access the uploaded photo." }, 400);

  const aiResponse = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${openAiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      max_tokens: 700,
      messages: [
        {
          role: "system",
          content: "Analyze the visible meal in this photo. Return JSON with keys name (short meal title string), calories, protein, carbs, fat (meal totals: whole kcal and grams), and items (array of the individual foods you can identify, 1 to 12 entries). Each item must have name (short food name string), grams (estimated edible portion weight, number), calories, protein, carbs, fat (that item's contribution for the stated portion). Base item macros on the stated gram portion. If the photo is unclear, give your best conservative estimate. These are approximate estimates, never a medical diagnosis.",
        },
        {
          role: "user",
          content: [
            { type: "text", text: "Estimate this meal's name, total nutrition, and individual food items with portions." },
            { type: "image_url", image_url: { url: signedImage.signedUrl, detail: "high" } },
          ],
        },
      ],
    }),
  });
  if (!aiResponse.ok) {
    const errorBody = await aiResponse.text();
    console.error("Nutrition analysis provider error:", aiResponse.status, errorBody);
    return respond({ error: "The meal photo could not be analyzed. Please try again." }, 502);
  }

  const completion = await aiResponse.json();
  let estimate: unknown;
  try {
    estimate = JSON.parse(completion.choices?.[0]?.message?.content ?? "");
  } catch {
    return respond({ error: "The meal analysis returned an unreadable result. Please try again." }, 502);
  }
  if (!estimate || typeof estimate !== "object") {
    return respond({ error: "The meal analysis returned an invalid result. Please try again." }, 502);
  }

  const result = estimate as Record<string, unknown>;
  const numbers = [result.calories, result.protein, result.carbs, result.fat].map(Number);
  const rawItems = Array.isArray(result.items) ? result.items.slice(0, 12) : [];
  const items: Array<Record<string, number | string>> = [];
  for (const rawItem of rawItems) {
    if (!rawItem || typeof rawItem !== "object" || Array.isArray(rawItem)) continue;
    const item = rawItem as Record<string, unknown>;
    const itemNumbers = [item.calories, item.protein, item.carbs, item.fat, item.grams].map(Number);
    if (
      typeof item.name !== "string" ||
      !item.name.trim() ||
      item.name.length > 80 ||
      itemNumbers.some((value) => !Number.isFinite(value) || value < 0 || value > 5000) ||
      Number(item.grams) <= 0
    ) {
      continue;
    }
    items.push({
      name: item.name.trim(),
      grams: Math.round(Number(item.grams)),
      calories: Math.round(Number(item.calories) * 10) / 10,
      protein: Math.round(Number(item.protein) * 10) / 10,
      carbs: Math.round(Number(item.carbs) * 10) / 10,
      fat: Math.round(Number(item.fat) * 10) / 10,
    });
  }
  if (
    typeof result.name !== "string" ||
    !result.name.trim() ||
    result.name.length > 120 ||
    numbers.some((value) => !Number.isFinite(value) || value < 0 || value > 10000)
  ) {
    return respond({ error: "The meal analysis returned invalid nutrition values. Please try again." }, 502);
  }

  // Prefer itemized sums for totals when items were identified.
  const totals = items.length
    ? items.reduce(
        (sum, item) => ({
          calories: sum.calories + Number(item.calories),
          protein: sum.protein + Number(item.protein),
          carbs: sum.carbs + Number(item.carbs),
          fat: sum.fat + Number(item.fat),
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 },
      )
    : { calories: numbers[0], protein: numbers[1], carbs: numbers[2], fat: numbers[3] };

  return respond({
    name: result.name.trim(),
    calories: Math.round(totals.calories),
    protein: Math.round(totals.protein * 10) / 10,
    carbs: Math.round(totals.carbs * 10) / 10,
    fat: Math.round(totals.fat * 10) / 10,
    items,
    estimate: true,
  });
});
