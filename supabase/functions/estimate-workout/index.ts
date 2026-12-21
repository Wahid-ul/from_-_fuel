import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

type WorkoutExercise = {
  name: string;
  sets: number;
  reps: number;
  weightKg: number;
  durationMinutes: number;
};

function respond(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: corsHeaders });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return Response.json({ ok: true }, { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const authorization = request.headers.get("Authorization");
  const projectUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const openAiKey = Deno.env.get("OPENAI_API_KEY");
  if (!authorization) return respond({ error: "Sign in before estimating a workout." }, 401);
  if (!projectUrl || !anonKey || !openAiKey) {
    return respond({ error: "Workout estimation is not configured. Contact the project administrator." }, 500);
  }

  const supabase = createClient(projectUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return respond({ error: "Sign in before estimating a workout." }, 401);

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.plan !== "pro" && profile?.plan !== "max") {
    return respond({ error: "Workout estimates require a Pro or Max plan.", code: "plan_required" }, 402);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return respond({ error: "Request must include workout details." }, 400);
  }
  if (!isRecord(payload) || !Array.isArray(payload.exercises)) {
    return respond({ error: "Request must include a list of exercises." }, 400);
  }

  const rawExercises = payload.exercises;
  if (rawExercises.length < 1 || rawExercises.length > 12) {
    return respond({ error: "Add between 1 and 12 exercises." }, 400);
  }
  const exercises: WorkoutExercise[] = [];
  for (const rawExercise of rawExercises) {
    if (!isRecord(rawExercise)) return respond({ error: "Invalid exercise details." }, 400);
    const { name, sets, reps, weightKg, durationMinutes } = rawExercise;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 80 ||
      typeof sets !== "number" || !Number.isInteger(sets) || sets < 1 || sets > 20 ||
      typeof reps !== "number" || !Number.isInteger(reps) || reps < 1 || reps > 100 ||
      typeof weightKg !== "number" || !Number.isFinite(weightKg) || weightKg < 0 || weightKg > 500 ||
      typeof durationMinutes !== "number" || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 180
    ) {
      return respond({ error: "One or more exercise values are outside the allowed range." }, 400);
    }
    exercises.push({ name: name.trim(), sets, reps, weightKg, durationMinutes });
  }

  const totalMinutes = exercises.reduce((sum, exercise) => sum + exercise.durationMinutes, 0);
  if (totalMinutes > 360) return respond({ error: "Workout duration cannot exceed 360 minutes." }, 400);

  const bodyWeightKg = payload.bodyWeightKg;
  if (
    bodyWeightKg !== undefined &&
    (typeof bodyWeightKg !== "number" || !Number.isFinite(bodyWeightKg) || bodyWeightKg < 20 || bodyWeightKg > 300)
  ) {
    return respond({ error: "Body weight must be between 20 and 300 kg." }, 400);
  }

  let aiResponse: Response;
  try {
    aiResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openAiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        response_format: { type: "json_object" },
        max_tokens: 180,
        messages: [
          {
            role: "system",
            content: "Estimate approximate active calories used during this strength-training session. Consider the person's body weight when provided, exercise names, lifted loads, sets, reps, and exercise durations. Do not treat lifted load as body weight. If body weight is absent, give a conservative general estimate. Return only JSON with caloriesBurned (whole non-negative kcal) and note (one short sentence stating this is an estimate). Do not claim precision or provide medical advice.",
          },
          {
            role: "user",
            content: JSON.stringify({ exercises, bodyWeightKg: bodyWeightKg ?? null, totalMinutes }),
          },
        ],
      }),
    });
  } catch (error) {
    console.error("Workout estimate provider request failed:", error);
    return respond({ error: "Could not reach the workout estimation service. Please try again." }, 502);
  }

  if (!aiResponse.ok) {
    const errorBody = await aiResponse.text();
    console.error("Workout estimate provider error:", aiResponse.status, errorBody);
    return respond({ error: "The workout could not be estimated. Please try again." }, 502);
  }

  let completion: unknown;
  try {
    completion = await aiResponse.json();
  } catch {
    return respond({ error: "The workout estimation service returned an unreadable response." }, 502);
  }
  const content = isRecord(completion) &&
    Array.isArray(completion.choices) &&
    isRecord(completion.choices[0]) &&
    isRecord(completion.choices[0].message)
    ? completion.choices[0].message.content
    : null;
  let result: unknown;
  try {
    result = typeof content === "string" ? JSON.parse(content) : null;
  } catch {
    return respond({ error: "The workout estimate returned an unreadable result. Please try again." }, 502);
  }
  if (
    !isRecord(result) ||
    typeof result.caloriesBurned !== "number" ||
    !Number.isInteger(result.caloriesBurned) ||
    result.caloriesBurned < 0 ||
    result.caloriesBurned > 1500 ||
    typeof result.note !== "string" ||
    result.note.length > 200
  ) {
    return respond({ error: "The workout estimate returned invalid values. Please try again." }, 502);
  }

  return respond({ caloriesBurned: result.caloriesBurned, note: result.note });
});
