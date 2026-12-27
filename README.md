# Personal 2027 Goal, Training & Life Tracker

A private, single-user, mobile-first full-stack web application for tracking exact numerical data across **Career (highest priority)**, **Physique & Strength (PPLPP + 70 kg / 80 / 100 / 130 kg targets)**, **Running (1,000 km/yr + strict sub-25/60/2:00/5:00 race targets)**, **Daily Steps (exact integer counts, 15,000/day = 105,000/week)**, and **Experiences (2 group trips + editable/pauseable swimming milestones)**.

Built with **Next.js 15 (App Router)**, **TypeScript (strict mode)**, **Tailwind CSS v4**, **Recharts**, **Zod**, **Vitest**, and **Supabase (PostgreSQL + Auth + RLS + Private Storage)**, ready for **Vercel** deployment and installable as a **PWA**.

---

## Key Data Integrity Guarantees

- **Zero fabricated data:** No sample steps, runs, weights, workouts, or career logs are ever seeded. Only your editable 2027 targets, weekly schedule, and swimming milestone labels are initialized.
- **Exact steps, missing ≠ zero:** Weekly totals sum exact entered integer counts. Unlogged days are explicitly tracked as `missing` and never treated as zero. Incomplete weeks display partial-week notices and separate averages over recorded days vs. all 7 calendar days.
- **Strict sub-time running targets:** Achieving sub-25:00 (5K), sub-60:00 (10K), sub-2:00:00 (HM), or sub-5:00:00 (Marathon) requires finishing **strictly under** the target time. Hitting exactly `25:00` shows `"Target reached, sub-target not yet reached"`. Training runs never count as race PBs unless explicitly marked as a PB.
- **Verified tested 1RM vs. Epley est. 1RM:** Strength targets (Bench 80 kg, Squat 100 kg, Deadlift 130 kg) are evaluated only against verified tested 1RMs. Epley estimated 1RMs are shown separately and labelled clearly as estimates. Warm-up sets are excluded from hard-set counts and loaded volume by default.
- **Timezone & weeks:** Canonical local timezone is `Asia/Kolkata` (calendar dates stored as `DATE`, timestamps as `TIMESTAMPTZ` UTC). Weeks are strictly **Monday–Sunday**.
- **Configurable goal year:** Defaults to `2027`, with Settings support to create and switch to `2028` and beyond.

---

## Architecture & Database Model

```
Browser / PWA (Mobile + Laptop)
        │  HTTPS + Supabase SSR Auth Cookies
        ▼
Next.js App Router (Vercel)
  ├── Middleware (src/middleware.ts) — session refresh + OWNER_EMAIL allowlist
  ├── Server Components — direct RLS-scoped PostgreSQL reads
  ├── API Routes (/api/steps, /api/runs, /api/workouts, /api/export, /api/import,
  │               /api/photos/signed-url, /api/account/reset, /api/health)
  └── Pure Domain Layer (src/lib/dates.ts, src/lib/domain/*.ts) — unit tested
        │
        ▼
Supabase (PostgreSQL + Auth + Private Storage Bucket 'progress-photos')
  └── Row Level Security on every table: auth.uid() = user_id AND is_allowed_owner()
```

### Core Tables (`supabase/migrations/0001_initial_schema.sql`)
- **Settings & Goals:** `user_settings`, `goal_years`, `goals`, `allowed_owners`
- **Schedule:** `weekly_schedule_slots` (Mon–Sun), `schedule_exceptions` (deload/rest/travel/illness/injury)
- **Daily Tracking:** `daily_logs`, `step_logs` (`UNIQUE(user_id, date, source)`), `body_measurements`, `progress_photos`
- **Strength:** `workout_templates`, `workout_logs`, `workout_exercises`, `workout_sets`, `tested_prs`
- **Running:** `run_logs` (distance in integer `distance_m`, duration in integer `elapsed_time_s`, dedup index on `(user_id, source, external_id)`), `race_goal_proofs`
- **Career:** `career_goals`, `career_tasks`, `career_sessions`, `dsa_logs`, `contest_logs`, `application_logs`, `assessment_logs`, `focus_timers` (synced across devices)
- **Experiences:** `trips`, `swimming_status`, `swimming_milestones`
- **Reviews & Imports:** `weekly_reviews`, `monthly_reviews`, `activity_sources`, `import_records`

---

## Environment Variables

Copy `.env.example` to `.env.local` (never commit `.env.local`):

| Variable | Scope | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Your Supabase Project URL (`Project Settings -> API`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Your Supabase `anon` / publishable key. |
| `OWNER_EMAIL` | **Server only** | Exact email allowed to access the app (single-user lock). |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** | Optional; not required for normal app operation. Never prefix with `NEXT_PUBLIC_`. |
| `NEXT_PUBLIC_APP_URL` | Public | Local or deployed URL (e.g. `https://your-app.vercel.app`). |
| `NEXT_PUBLIC_DEFAULT_TIMEZONE` | Public | Defaults to `Asia/Kolkata`. |
| `NEXT_PUBLIC_DEFAULT_GOAL_YEAR` | Public | Defaults to `2027`. |

---

## Step-by-Step Setup & Deployment

### 1. Create Supabase Project & Apply Migrations
1. Create a new project at https://supabase.com.
2. Open **SQL Editor** and run, in order:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_seed_helpers.sql`
3. Optionally run `supabase/verify_rls.sql` to confirm RLS is enabled on every table, the `progress-photos` bucket is private (`public = false`), and unique/check constraints are active.

### 2. Configure Owner-Only Auth (Critical Security Step)
1. Go to **Authentication → Providers → Email** in Supabase:
   - Enable Email/Password.
   - Disable **Allow new users to sign up** under **Authentication → Settings** (so strangers cannot register).
2. Go to **Authentication → Users → Add User** and create your single owner account (email + strong password, auto-confirm enabled).
3. Copy that user's `UUID` and run this defense-in-depth SQL snippet in Supabase SQL Editor so even direct REST calls from any other account are blocked by Postgres RLS:
   ```sql
   INSERT INTO public.allowed_owners (user_id, email, note)
   VALUES ('<YOUR-USER-UUID>', '<YOUR-EMAIL>', 'Owner');
   ```
4. Under **Authentication → URL Configuration**, add your local (`http://localhost:3000/auth/callback`) and production (`https://<your-vercel-domain>/auth/callback`) redirect URLs.

### 3. Local Development & Verification
```bash
npm install
cp .env.example .env.local   # fill in Supabase URL, anon key, OWNER_EMAIL
npm run dev                  # http://localhost:3000
npm test                     # Vitest domain calculation tests
npm run typecheck            # TypeScript strict check
npm run lint                 # ESLint check
npm run build                # Production build
```

### 4. Deploy to Vercel
1. Push this repository to a **private** GitHub repository.
2. Import the repository at https://vercel.com/new.
3. Add environment variables in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `OWNER_EMAIL`
   - `NEXT_PUBLIC_APP_URL` (your assigned Vercel URL)
   - `NEXT_PUBLIC_DEFAULT_TIMEZONE=Asia/Kolkata`
   - `NEXT_PUBLIC_DEFAULT_GOAL_YEAR=2027`
4. Deploy. Open the HTTPS URL on both your phone and laptop.
5. On Android Chrome, tap **Menu → Install app / Add to Home Screen** to install as a PWA.

### 5. First-Day Setup Guide
1. Sign in with your owner email and password — your empty 2027 targets, default editable PPLPP + 3-run weekly schedule, and 8 editable swimming milestones initialize automatically.
2. Open **Training → Schedule** to adjust which push/pull days carry your threshold and interval runs, and confirm Sunday long run.
3. Open **Career** to add your personal goals, tasks, and optional 2027/28 aspirations.
4. Use **Today** daily to log exact steps, body weight, career tasks/focus timer, strength workouts, and runs.

---

## Backup & Export
Visit **Settings → Export & backup** to download:
- Full JSON backup of all user-owned database tables.
- Individual CSV exports for **Steps**, **Runs**, **Workouts**, **Body Metrics**, and **Career Sessions**.
- CSV imports for **Steps** and **Runs** include a preview step, validation error list, and duplicate/conflict confirmation before writing to PostgreSQL.

> **Progress Photos:** Binary images are stored inside the private Supabase Storage bucket `progress-photos` (`{user_id}/{date}/{uuid}.{ext}`), referenced by `storage_path` in the exported JSON.

---

## Explicitly Not Implemented (No Fake Placeholders)
- **Automated Health Connect / Samsung Health / Strava OAuth sync:** Schema includes `source`, `external_id`, deduplication indexes, and `activity_sources` rows explicitly marked `Not connected`. Use manual entry or CSV import.
- **Browser push notifications:** No fake toggles are rendered because Web Push VAPID delivery is not configured.
- **Job board scraping / automatic opening monitoring:** All applications/OAs are manually logged.
- **Multi-user / social features / leaderboards:** Intentionally omitted by design (single-user private app).
