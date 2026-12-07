# Form & Fuel

A React nutrition and fitness dashboard. It supports manual meal logging, macro and calorie progress, adjustable daily targets, a beginner-friendly strength/cardio plan, and AI-assisted meal-photo estimates.

## Run locally

```powershell
npm install
npm run dev
```

Without Supabase credentials the app runs in **demo mode**. Demo meals and targets are stored in this browser only. Photo analysis and account sync require the backend setup below. Demo-mode browser data is not automatically deleted from the browser; it is local to this device.

## Supabase setup

1. Create a Supabase project and copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the Supabase dashboard. Existing projects using `VITE_SUPABASE_ANON_KEY` are also supported.
2. Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL editor. It creates row-level security policies, a private photo bucket and a scheduled cleanup job. A database trigger sets each meal's expiry to three days after creation; the cleanup job deletes expired rows and photo objects.
3. Install the [Supabase CLI](https://supabase.com/docs/guides/cli) and link your project.
4. Set an OpenAI API key as an Edge Function secret and deploy the analyzer:

   ```powershell
   supabase secrets set OPENAI_API_KEY=your-key
   supabase functions deploy analyze-meal
   ```

The `analyze-meal` Edge Function checks the authenticated user, accesses only that user's private uploaded image, and requests a structured nutrition estimate. The provider key stays server-side. Estimates from photos are approximate; check portions and food labels when accuracy matters.

## Privacy and fitness notes

With Supabase configured, account data is protected by user-scoped RLS policies. Uploaded images and their meal records are removed by a scheduled database job within roughly 15 minutes after reaching the three-day retention limit. Demo-mode data stays in browser local storage and is pruned by the app after three days; clearing site data removes it immediately.

Exercise suggestions are general wellness guidance, not a medical plan or a way to compensate for food intake. Adjust for your fitness level and consult a qualified professional if needed.
