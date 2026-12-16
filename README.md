# Form & Fuel

A React nutrition and fitness dashboard. It supports manual meal logging, macro and calorie progress, adjustable daily targets, a beginner-friendly strength/cardio plan, and AI-assisted meal-photo estimates. In the **Log a meal** form, upload a food photo to estimate and prefill the meal name, calories, protein, carbs, and fat; review or edit the estimate before saving.

On the first signed-in visit, users choose Training or Everyday mode before taking a mode-specific guided tour. The guide explains calorie balance, food-based macro totals, photo estimates, meal logging, activity/workout tracking, goals, and data retention. Users can skip it; setup completion is remembered in the current browser for that account.

The profile and progress page lets users edit personal health details, choose their dashboard mode, record daily weight check-ins, and view recent nutrition, activity, and weight trends. Daily calorie and macro targets remain manually managed and are not recalculated from profile details.

## Run locally

```powershell
npm install
npm run dev
```

Without Supabase credentials the app runs in **demo mode**. Demo meals and targets are stored in this browser only. Photo analysis and account sync require the backend setup below. Demo-mode browser data is not automatically deleted from the browser; it is local to this device.

## Supabase setup

1. Create a Supabase project and copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the Supabase dashboard. Existing projects using `VITE_SUPABASE_ANON_KEY` are also supported.
2. Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL editor. It creates row-level security policies, a private photo bucket and a scheduled cleanup job. A database trigger sets each meal's expiry to three days after creation; the cleanup job deletes expired meal/activity rows, weight check-ins, and photo objects. The profile table stores health details and selected dashboard/day modes.
3. In the Supabase Dashboard, open **Edge Functions** and create `analyze-meal` and `estimate-workout` using the dashboard editor. Paste in [`supabase/functions/analyze-meal/index.ts`](./supabase/functions/analyze-meal/index.ts) and [`supabase/functions/estimate-workout/index.ts`](./supabase/functions/estimate-workout/index.ts), respectively. Disable each function's **Verify JWT** gateway option so browser `OPTIONS` preflights reach the function; each handler verifies the user's JWT itself.
4. In the dashboard's **Edge Function Secrets**, add `OPENAI_API_KEY` with your OpenAI API key. Keep this key server-side; do not put it in `.env.local` or any `VITE_` variable.

The `analyze-meal` Edge Function checks the authenticated user, accesses only that user's private uploaded image, and requests a structured nutrition estimate. The `estimate-workout` Edge Function checks the authenticated user and requests an approximate strength-session calorie estimate based on exercise names, sets, reps, lifted weight, duration, and optional body weight. Both use the server-side provider key. Estimates are approximate; check portions and food labels when accuracy matters, and don't treat exercise estimates as precise measurements.

If you already have a project created from an earlier schema, run [`supabase/migrations/20261208_everyday_mode.sql`](./supabase/migrations/20261208_everyday_mode.sql) in Supabase SQL Editor before selecting Everyday mode. It adds missing profile columns, creates the user-protected activity log table, and extends the existing cleanup job to remove activity logs after three days.

For an existing project, also run [`supabase/migrations/20261208_strength_workout_details.sql`](./supabase/migrations/20261208_strength_workout_details.sql) to add temporary exercise details to activity logs.

For an existing project, run [`supabase/migrations/20261209_profile_health_weight_checkins.sql`](./supabase/migrations/20261209_profile_health_weight_checkins.sql) to add health profile fields and a user-protected weight check-in table. It also extends the existing three-day cleanup job and adds the atomic weight check-in function. Profile details remain saved until edited; dated weight check-ins expire after three days.

The Training-mode **Track today's workout** form records each exercise, sets, reps, lifted weight, and time. It requests an AI estimate before saving the workout; saving adds the estimated activity calories to the calorie balance. Workout details expire with activity logs after three days. Optional body weight is used only for the estimate and is not stored.

The fueling card opens the regular meal logger, so logged foods update calories and macros eaten and reduce their remaining targets. Logged workout/everyday activity offsets the remaining calorie target only; macro progress remains based on food. Activity-calorie estimates are approximate.

## Privacy and fitness notes

With Supabase configured, account data is protected by user-scoped RLS policies. Uploaded images and their meal records are removed by a scheduled database job within roughly 15 minutes after reaching the three-day retention limit. Demo-mode data stays in browser local storage and is pruned by the app after three days; clearing site data removes it immediately.

Exercise suggestions are general wellness guidance, not a medical plan or a way to compensate for food intake. Adjust for your fitness level and consult a qualified professional if needed.
