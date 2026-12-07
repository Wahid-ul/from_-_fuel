import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const authorization = request.headers.get("Authorization");
  const projectUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const openAiKey = Deno.env.get("OPENAI_API_KEY");
  if (!authorization || !projectUrl || !anonKey || !openAiKey) {
    return respond({ error: "Meal analysis is not configured. Contact the project administrator." }, 500);
  }

  const supabase = createClient(projectUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return respond({ error: "Sign in before analyzing a meal photo." }, 401);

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
      max_tokens: 300,
      messages: [
        {
          role: "system",
          content: "Estimate nutrition for the visible food in this meal photo. Return JSON with keys name (short descriptive string), calories (whole kcal), protein, carbs, fat (grams, one decimal maximum). Estimate realistic portions. If the photo is unclear, give your best conservative estimate. This is an approximate estimate, never a medical diagnosis.",
        },
        {
          role: "user",
          content: [
            { type: "text", text: "Estimate this meal's calories and macronutrients." },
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
  if (
    typeof result.name !== "string" ||
    !result.name.trim() ||
    result.name.length > 120 ||
    numbers.some((value) => !Number.isFinite(value) || value < 0 || value > 10000)
  ) {
    return respond({ error: "The meal analysis returned invalid nutrition values. Please try again." }, 502);
  }

  return respond({
    name: result.name.trim(),
    calories: Math.round(numbers[0]),
    protein: Math.round(numbers[1] * 10) / 10,
    carbs: Math.round(numbers[2] * 10) / 10,
    fat: Math.round(numbers[3] * 10) / 10,
    estimate: true,
  });
});
