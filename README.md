# Form & Fuel

A React nutrition and fitness dashboard. It supports manual meal logging, macro and calorie progress, adjustable daily targets, a beginner-friendly strength/cardio plan, and AI-assisted meal-photo estimates. In the **Log a meal** form, upload a food photo to estimate and prefill the meal name, calories, protein, carbs, and fat; review or edit the estimate before saving. The **Log a meal** form is itemized: a meal name followed by food rows. Each row searches the Indian food database (INDB) — picking a suggestion fills macros from that food's per-100 g values scaled by the portion (grams or bowls; bowl weights come from `food_items.bowl_g`, falling back to 150 g). Foods not in the database can use manually entered macros per portion. Meal totals are computed from the items but remain editable, and the breakdown is stored in `meal_logs.items`. Uploading a photo returns the meal name plus individual foods with estimated portions; each is matched to the database when possible, with AI estimates kept as editable fallbacks.

On the first signed-in visit, users choose Training or Everyday mode before taking a mode-specific guided tour. The guide explains calorie balance, food-based macro totals, photo estimates, meal logging, activity/workout tracking, goals, and data retention. Users can skip it; setup completion is remembered in the current browser for that account.

The profile and progress page lets users edit personal health details, choose their dashboard mode, record daily weight check-ins, and view recent nutrition, activity, and weight trends. Daily calorie and macro targets remain manually managed and are not recalculated from profile details.

A floating **Fuel coach** chat button opens an assistant scoped to nutrition, macros, workouts, recovery, and general wellness. The `coach-chat` Edge Function enforces that scope server-side and politely redirects off-topic questions; it uses the same server-side `OPENAI_API_KEY` as the other functions and is unavailable in demo mode.

### Plans and subscriptions

Accounts have a plan stored on `profiles.plan`: `free`, `pro`, or `max`. Manual meal/activity logging works on every plan. Paid features are gated in the app and enforced server-side:

- **Pro** (₹200/month): AI meal-photo analysis, food/recipe suggestion dropdowns and meal-name autofill, Fuel coach chat, AI workout estimates.
- **Max** (₹500/month): everything in Pro plus dietitian progress sharing.

Billing uses Razorpay subscriptions. The `razorpay-checkout` Edge Function creates a Razorpay subscription and returns its ID + key for the browser checkout; `razorpay-webhook` verifies the `X-Razorpay-Signature` HMAC, updates `subscriptions` and `profiles.plan`, and revokes `dietitian_assignments` when the plan drops below Max; `razorpay-sync` reconciles plan state right after checkout completes. If a subscription lapses, the webhook downgrades the profile only when no other active subscription remains.

## Run locally

```powershell
npm install
npm run dev
```

Without Supabase credentials the app runs in **demo mode**. Demo meals and targets are stored in this browser only. Photo analysis and account sync require the backend setup below. Demo-mode browser data is not automatically deleted from the browser; it is local to this device.

## Supabase setup

1. Create a Supabase project and copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the Supabase dashboard. Existing projects using `VITE_SUPABASE_ANON_KEY` are also supported.
2. Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL editor. It creates row-level security policies, a private photo bucket and a scheduled cleanup job. A database trigger sets each meal's expiry to three days after creation; the cleanup job deletes expired meal/activity rows, weight check-ins, and photo objects. The profile table stores health details and selected dashboard/day modes.
3. In the Supabase Dashboard, open **Edge Functions** and create `analyze-meal`, `estimate-workout`, and `coach-chat` using the dashboard editor. Paste in [`supabase/functions/analyze-meal/index.ts`](./supabase/functions/analyze-meal/index.ts), [`supabase/functions/estimate-workout/index.ts`](./supabase/functions/estimate-workout/index.ts), and [`supabase/functions/coach-chat/index.ts`](./supabase/functions/coach-chat/index.ts), respectively. Disable each function's **Verify JWT** gateway option so browser `OPTIONS` preflights reach the function; each handler verifies the user's JWT itself.
4. In the dashboard's **Edge Function Secrets**, add `OPENAI_API_KEY` with your OpenAI API key. Keep this key server-side; do not put it in `.env.local` or any `VITE_` variable.
5. For paid plans, run [`supabase/migrations/20261221_subscriptions.sql`](./supabase/migrations/20261221_subscriptions.sql) in the SQL Editor, then create the `razorpay-checkout`, `razorpay-webhook`, and `razorpay-sync` Edge Functions from [`supabase/functions/`](./supabase/functions/). In Edge Function Secrets add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` (from the Razorpay dashboard), and `RAZORPAY_WEBHOOK_SECRET` (the secret you configure on the webhook in Razorpay → Settings → Webhooks, pointing at the `razorpay-webhook` function URL). Set each function's webhook endpoint secret accordingly; `razorpay-webhook` verifies signatures itself, so leave **Verify JWT** off for it and `razorpay-checkout`/`razorpay-sync` keep JWT verification on (they check the user session).

The `analyze-meal` Edge Function checks the authenticated user, accesses only that user's private uploaded image, and requests a structured nutrition estimate. The `estimate-workout` Edge Function checks the authenticated user and requests an approximate strength-session calorie estimate based on exercise names, sets, reps, lifted weight, duration, and optional body weight. Both use the server-side provider key. Estimates are approximate; check portions and food labels when accuracy matters, and don't treat exercise estimates as precise measurements.

If you already have a project created from an earlier schema, run [`supabase/migrations/20261208_everyday_mode.sql`](./supabase/migrations/20261208_everyday_mode.sql) in Supabase SQL Editor before selecting Everyday mode. It adds missing profile columns, creates the user-protected activity log table, and extends the existing cleanup job to remove activity logs after three days.

For an existing project, also run [`supabase/migrations/20261208_strength_workout_details.sql`](./supabase/migrations/20261208_strength_workout_details.sql) to add temporary exercise details to activity logs.

For an existing project, run [`supabase/migrations/20261209_profile_health_weight_checkins.sql`](./supabase/migrations/20261209_profile_health_weight_checkins.sql) to add health profile fields and a user-protected weight check-in table. It also extends the existing three-day cleanup job and adds the atomic weight check-in function. Profile details remain saved until edited; dated weight check-ins expire after three days.

### Dietitian admin portal

After the base schema and the earlier profile/weight migration are installed, run [`supabase/migrations/20261210_dietitian_portal.sql`](./supabase/migrations/20261210_dietitian_portal.sql) in the Supabase SQL Editor. Run it for new projects as well as existing projects. The migration adds protected owner/dietitian roles, applications, user-controlled sharing assignments, constrained target/review functions, and user notifications. It also extends the existing cleanup function so reviews and notifications expire after three days.

Then run [`supabase/migrations/20261217_dietitian_owner_decisions.sql`](./supabase/migrations/20261217_dietitian_owner_decisions.sql). It adds the owner approve/decline function used by the admin workspace and ensures dietitian access is activated only after both owner approval and email confirmation — confirming an email alone never grants access. Also run [`supabase/migrations/20261217_first_owner_setup.sql`](./supabase/migrations/20261217_first_owner_setup.sql), which adds a one-time "Make this account the owner" button on `/admin` for the first account — it disappears as soon as any owner exists.

For meal-name suggestions, run [`supabase/migrations/20261218_food_items.sql`](./supabase/migrations/20261218_food_items.sql) and then [`supabase/seed/food_items.sql`](./supabase/seed/food_items.sql) (the INDB 2024.11 food composition table, ~1,014 foods). Values are per 100 g edible portion. Also run [`supabase/migrations/20261218_meal_items.sql`](./supabase/migrations/20261218_meal_items.sql), which adds the `items` jsonb column to `meal_logs` and a nullable `bowl_g` column to `food_items` for per-food bowl portions.

If you already ran an earlier copy of this migration and `/admin` reports `permission denied for table app_roles`, run these grants in the SQL Editor:

```sql
revoke all on table
  public.app_roles,
  public.dietitian_applications,
  public.dietitian_directory,
  public.dietitian_assignments,
  public.dietitian_reviews,
  public.user_notifications
from anon;

grant select on table
  public.app_roles,
  public.dietitian_applications,
  public.dietitian_directory,
  public.dietitian_reviews,
  public.user_notifications
to authenticated;
grant select, insert, update, delete on table public.dietitian_assignments to authenticated;
```

To bootstrap the first owner without that button, first create and confirm that person's regular account, replace `owner@example.com` below with its exact email, then run this once in the SQL Editor (only needed if the one-time claim button is unavailable):

```sql
do $$
declare
  owner_user_id uuid;
begin
  select id into owner_user_id
  from auth.users
  where lower(email) = lower('owner@example.com');

  if owner_user_id is null then
    raise exception 'Create the owner account before running this bootstrap query.';
  end if;

  insert into public.app_roles (user_id, role)
  values (owner_user_id, 'owner')
  on conflict (user_id, role) do nothing;
end;
$$;
```

Reload the app or sign in again after bootstrapping so the new owner role is loaded.

Dietitian registration and sign-in are separate from regular user authentication at `/admin` (for example, `http://localhost:5173/admin` during local development). A signed-in user can also apply there. An application only creates a pending request; it does not grant elevated access. An owner reviews the supplied professional details and approves or declines applications in the Dietitian admin workspace. Approved dietitians see only users who explicitly select them from Profile & progress, and users can revoke that access at any time. Dietitians can change assigned users' nutrition goals through a server-validated function; each update notifies the user.

Daily approvals are checked server-side: net calories (food calories minus logged activity calories), protein, carbs, and fat must each be within ±10% of the assigned target. A dietitian can still send feedback for days outside that range, but cannot approve them. Users see decisions and remarks on the separate Notifications page. Daily reviews and notifications are automatically removed after three days.

The Training-mode **Track today's workout** form records each exercise, sets, reps, lifted weight, and time. It requests an AI estimate before saving the workout; saving adds the estimated activity calories to the calorie balance. Workout details expire with activity logs after three days. Optional body weight is used only for the estimate and is not stored.

The fueling card opens the regular meal logger, so logged foods update calories and macros eaten and reduce their remaining targets. Logged workout/everyday activity offsets the remaining calorie target only; macro progress remains based on food. Activity-calorie estimates are approximate.

## Privacy and fitness notes

With Supabase configured, account data is protected by user-scoped RLS policies. Dietitian access to profiles and progress logs additionally requires an active user-selected assignment; role grants are never based on user-editable metadata. Uploaded images and their meal records are removed by a scheduled database job within roughly 15 minutes after reaching the three-day retention limit. Demo-mode data stays in browser local storage and is pruned by the app after three days; clearing site data removes it immediately.

Exercise suggestions are general wellness guidance, not a medical plan or a way to compensate for food intake. Adjust for your fitness level and consult a qualified professional if needed.
