# Trilorah's cloud project

The desktop app compiles in this project's URL and publishable key
(`electron/cloud/supabaseDefaults.ts`). Besides the companion/QR features,
the project now runs the **service gate** — the function that holds the
owner's Deepgram, Hugging Face and YouVersion keys so installers ship with
none (`functions/service-gate/index.ts` explains the routes).

## Deploying the service gate

Everything runs from the repo root with `npx supabase` (no install needed).
`<ref>` is the project ref — the subdomain of the URL in
`supabaseDefaults.ts` (currently `lmuuvwetrgmrphpkfywm`).

1. **Sign in and link** (first time only):

   ```sh
   npx supabase login
   npx supabase link --project-ref <ref>
   ```

2. **Enable anonymous sign-in** — dashboard → Authentication → Sign In /
   Up → toggle **Allow anonymous sign-ins**. Without it every install's
   first call fails and the app stays on whisper-local + bundled Bibles.

3. **Create the usage table** (runs `migrations/…_service_gate.sql`):

   ```sh
   npx supabase db push
   ```

4. **Give the function the keys** (reads your `.env.local` values):

   ```sh
   npx supabase secrets set DEEPGRAM_API_KEY=... HF_API_TOKEN=... YOUVERSION_APP_KEY=...
   ```

5. **Deploy** — `--no-verify-jwt` because the Bible route carries its JWT in
   the app-key header, not `Authorization`; the function checks every route
   itself:

   ```sh
   npx supabase functions deploy service-gate --no-verify-jwt
   ```

6. **Prove it** (expects `{"error":"no session"}` — a 401 means the gate is
   up and refusing strangers, which is the point):

   ```sh
   curl -s -X POST https://<ref>.supabase.co/functions/v1/service-gate/speech-grant
   ```

## Sound-check reports

Churches that turn on "report sound checks to Trilorah" in the Console send
what each check of a taught app found (app, version, which steps resolved;
nothing about the church) to the website's `/api/recipes/report`, which
inserts into `recipe_reports` (`migrations/…_recipe_reports.sql`, applied
with `npx supabase db push`). The anon role may insert and nothing else;
`trilorah.com/recipes/health` reads them with the project's secret key
(`SUPABASE_SECRET_KEY` in the site's environment) and shows app × version ×
ability pass rates for the last 90 days.

## Recipes churches offer

"Send to Trilorah" beside a taught app in the Console posts the recipe (with
the app's name and version; nothing about the church) to the website's
`/api/recipes/submit`, which inserts into `recipe_submissions`
(`migrations/…_recipe_submissions.sql`). Review from the repo root with
`node scripts/review-recipe-submissions.mjs` (lists what is new; `--show`,
`--take <id> --as <name>`, `--decline <id>`), which reads with the secret key
from `web/.env.local`.

## Changing a key later

`npx supabase secrets set NAME=newvalue` and redeploy the function — no new
app release, every install picks it up on its next request.

## Watching usage

`gate_usage` holds one row per device per day per service (`speech`, `llm`,
`bible`). Daily limits live at the top of `functions/service-gate/index.ts`.
A misbehaving device can be cut off by deleting its anonymous user in
Authentication → Users (its session dies with it).
