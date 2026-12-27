-- Personal 2027 Goal, Training & Life Tracker
-- Initial PostgreSQL Schema for Supabase (Auth + RLS + Private Storage)
-- Timezone convention: Calendar dates stored as DATE (Asia/Kolkata local date);
-- timestamps stored as TIMESTAMPTZ (UTC).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Helper: auto-update updated_at
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- Optional DB-level owner allowlist (defense-in-depth alongside disabled
-- public sign-ups and server-side OWNER_EMAIL check).
-- If this table is empty, auth.uid() = user_id governs access.
-- Once the owner inserts their auth user_id, ONLY listed users pass RLS.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.allowed_owners (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.allowed_owners ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allowed_owners_self_select"
  ON public.allowed_owners FOR SELECT
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.is_allowed_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND (
      NOT EXISTS (SELECT 1 FROM public.allowed_owners)
      OR EXISTS (SELECT 1 FROM public.allowed_owners WHERE user_id = auth.uid())
    );
$$;

REVOKE ALL ON FUNCTION public.is_allowed_owner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_allowed_owner() TO authenticated;

-- ---------------------------------------------------------------------------
-- 1. User settings (1 row per user)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  active_goal_year INT NOT NULL DEFAULT 2027 CHECK (active_goal_year BETWEEN 2020 AND 2100),
  distance_unit TEXT NOT NULL DEFAULT 'km' CHECK (distance_unit IN ('km', 'mi')),
  weight_unit TEXT NOT NULL DEFAULT 'kg' CHECK (weight_unit IN ('kg', 'lb')),
  daily_step_target INT NOT NULL DEFAULT 15000 CHECK (daily_step_target BETWEEN 100 AND 100000),
  theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
  daily_checklist_config JSONB NOT NULL DEFAULT '[
    {"id":"steps","label":"Steps logged","enabled":true,"optional":false},
    {"id":"lift","label":"Planned lift logged","enabled":true,"optional":false},
    {"id":"run","label":"Planned run logged","enabled":true,"optional":false},
    {"id":"career","label":"Career task or session logged","enabled":true,"optional":false},
    {"id":"weight","label":"Body weight logged","enabled":true,"optional":true},
    {"id":"reflection","label":"Daily reflection","enabled":true,"optional":true}
  ]'::jsonb,
  in_app_reminders JSONB NOT NULL DEFAULT '{
    "stepsReminderEnabled": false,
    "weeklyReviewReminderEnabled": false,
    "plannedSessionReminderEnabled": false
  }'::jsonb,
  initialized_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 2. Goal years & configurable goals
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.goal_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  year INT NOT NULL CHECK (year BETWEEN 2020 AND 2100),
  label TEXT,
  is_active BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, year)
);

CREATE TABLE IF NOT EXISTS public.goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_year INT NOT NULL CHECK (goal_year BETWEEN 2020 AND 2100),
  category TEXT NOT NULL CHECK (category IN ('career', 'physique', 'strength', 'running', 'steps', 'experiences', 'other')),
  key TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  target_numeric NUMERIC(12, 3),
  target_unit TEXT,
  comparison TEXT CHECK (comparison IN ('gte', 'lte', 'lt', 'gt', 'eq')),
  priority INT NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 5),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'achieved', 'paused', 'not_feasible', 'archived')),
  achieved_at TIMESTAMPTZ,
  completion_proof TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, goal_year, key)
);

-- ---------------------------------------------------------------------------
-- 3. Weekly schedule planner (Mon=1 .. Sun=7) & schedule exceptions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.weekly_schedule_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  is_rest_day BOOLEAN NOT NULL DEFAULT false,
  lift_type TEXT CHECK (lift_type IN ('push', 'pull', 'legs', 'upper', 'lower', 'full_body', 'custom')),
  lift_label TEXT,
  run_type TEXT CHECK (run_type IN ('easy', 'long', 'threshold', 'intervals', 'tempo', 'recovery', 'race', 'time_trial', 'other')),
  run_is_optional BOOLEAN NOT NULL DEFAULT false,
  planned_run_distance_m INT CHECK (planned_run_distance_m IS NULL OR planned_run_distance_m > 0),
  planned_run_duration_s INT CHECK (planned_run_duration_s IS NULL OR planned_run_duration_s > 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, day_of_week)
);

CREATE TABLE IF NOT EXISTS public.schedule_exceptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  exception_type TEXT NOT NULL CHECK (exception_type IN ('deload', 'rest', 'travel', 'illness', 'injury', 'other')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, date)
);

-- ---------------------------------------------------------------------------
-- 4. Strength training: templates, logs, exercises, sets, tested PRs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workout_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  workout_type TEXT NOT NULL CHECK (workout_type IN ('push', 'pull', 'legs', 'upper', 'lower', 'full_body', 'custom')),
  notes TEXT,
  exercises JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workout_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  started_at TIMESTAMPTZ,
  workout_type TEXT NOT NULL CHECK (workout_type IN ('push', 'pull', 'legs', 'upper', 'lower', 'full_body', 'custom')),
  title TEXT,
  duration_s INT CHECK (duration_s IS NULL OR duration_s > 0),
  template_id UUID REFERENCES public.workout_templates(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('in_progress', 'completed')),
  notes TEXT,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_workout_logs_user_date ON public.workout_logs(user_id, date DESC);

CREATE TABLE IF NOT EXISTS public.workout_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workout_id UUID NOT NULL REFERENCES public.workout_logs(id) ON DELETE CASCADE,
  position INT NOT NULL DEFAULT 0,
  exercise_name TEXT NOT NULL,
  equipment TEXT,
  muscle_group TEXT,
  superset_group TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_workout_exercises_workout ON public.workout_exercises(workout_id, position);
CREATE INDEX IF NOT EXISTS idx_workout_exercises_user_name ON public.workout_exercises(user_id, lower(exercise_name));

CREATE TABLE IF NOT EXISTS public.workout_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workout_exercise_id UUID NOT NULL REFERENCES public.workout_exercises(id) ON DELETE CASCADE,
  position INT NOT NULL DEFAULT 0,
  set_type TEXT NOT NULL DEFAULT 'working' CHECK (set_type IN ('warmup', 'working', 'drop', 'failure')),
  is_hard_set BOOLEAN NOT NULL DEFAULT true,
  reps INT NOT NULL CHECK (reps > 0 AND reps <= 500),
  load_kg NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (load_kg >= 0 AND load_kg <= 1000),
  is_bodyweight BOOLEAN NOT NULL DEFAULT false,
  is_assisted BOOLEAN NOT NULL DEFAULT false,
  rpe NUMERIC(3, 1) CHECK (rpe IS NULL OR (rpe >= 1 AND rpe <= 10)),
  rir SMALLINT CHECK (rir IS NULL OR (rir >= 0 AND rir <= 15)),
  rest_s INT CHECK (rest_s IS NULL OR (rest_s >= 0 AND rest_s <= 3600)),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_workout_sets_exercise ON public.workout_sets(workout_exercise_id, position);

CREATE TABLE IF NOT EXISTS public.tested_prs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  lift_key TEXT NOT NULL CHECK (lift_key IN ('bench', 'squat', 'deadlift', 'ohp', 'custom')),
  exercise_name TEXT NOT NULL,
  load_kg NUMERIC(6, 2) NOT NULL CHECK (load_kg > 0 AND load_kg <= 1000),
  reps INT NOT NULL DEFAULT 1 CHECK (reps > 0 AND reps <= 50),
  is_tested_1rm BOOLEAN NOT NULL DEFAULT true,
  source_workout_id UUID REFERENCES public.workout_logs(id) ON DELETE SET NULL,
  proof_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tested_prs_user_lift ON public.tested_prs(user_id, lift_key, date DESC);

-- ---------------------------------------------------------------------------
-- 5. Running logs & race goal proofs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.run_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  run_type TEXT NOT NULL CHECK (run_type IN ('easy', 'long', 'threshold', 'intervals', 'tempo', 'recovery', 'race', 'time_trial', 'other')),
  is_optional BOOLEAN NOT NULL DEFAULT false,
  is_planned BOOLEAN NOT NULL DEFAULT false,
  distance_m INT NOT NULL CHECK (distance_m > 0 AND distance_m <= 500000),
  elapsed_time_s INT NOT NULL CHECK (elapsed_time_s > 0 AND elapsed_time_s <= 604800),
  moving_time_s INT CHECK (moving_time_s IS NULL OR (moving_time_s > 0 AND moving_time_s <= 604800)),
  pace_input_mode TEXT NOT NULL DEFAULT 'derived' CHECK (pace_input_mode IN ('derived', 'manual_pace')),
  manual_pace_s_per_km INT CHECK (manual_pace_s_per_km IS NULL OR manual_pace_s_per_km > 0),
  avg_hr INT CHECK (avg_hr IS NULL OR (avg_hr BETWEEN 30 AND 250)),
  max_hr INT CHECK (max_hr IS NULL OR (max_hr BETWEEN 30 AND 260)),
  elevation_gain_m INT CHECK (elevation_gain_m IS NULL OR (elevation_gain_m >= 0 AND elevation_gain_m <= 20000)),
  cadence_spm INT CHECK (cadence_spm IS NULL OR (cadence_spm BETWEEN 80 AND 260)),
  rpe NUMERIC(3, 1) CHECK (rpe IS NULL OR (rpe >= 1 AND rpe <= 10)),
  surface TEXT,
  shoes TEXT,
  route TEXT,
  weather TEXT,
  is_race BOOLEAN NOT NULL DEFAULT false,
  is_pb BOOLEAN NOT NULL DEFAULT false,
  pb_distance_key TEXT CHECK (pb_distance_key IS NULL OR pb_distance_key IN ('1k', 'mile', '5k', '10k', '15k', '20k', 'hm', '30k', 'marathon', 'custom')),
  pb_custom_label TEXT,
  interval_structure JSONB,
  splits JSONB,
  external_url TEXT,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'imported', 'other')),
  external_id TEXT,
  notes TEXT,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_run_logs_user_date ON public.run_logs(user_id, date DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_run_logs_dedup
  ON public.run_logs(user_id, source, external_id)
  WHERE external_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.race_goal_proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_year INT NOT NULL CHECK (goal_year BETWEEN 2020 AND 2100),
  distance_key TEXT NOT NULL CHECK (distance_key IN ('5k', '10k', 'hm', 'marathon')),
  run_id UUID REFERENCES public.run_logs(id) ON DELETE SET NULL,
  date DATE NOT NULL,
  time_s INT NOT NULL CHECK (time_s > 0),
  proof_notes TEXT,
  source_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 6. Daily steps (exact integers, no double-counting)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.step_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  steps INT NOT NULL CHECK (steps >= 0 AND steps <= 250000),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'health_connect', 'samsung_health', 'csv_import', 'other')),
  external_id TEXT,
  notes TEXT,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, date, source)
);

CREATE INDEX IF NOT EXISTS idx_step_logs_user_date ON public.step_logs(user_id, date DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_step_logs_external_dedup
  ON public.step_logs(user_id, source, external_id)
  WHERE external_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 7. Daily logs (status, checklist, optional recovery/nutrition/reflection)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.daily_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  planned_lift_status TEXT NOT NULL DEFAULT 'not_scheduled'
    CHECK (planned_lift_status IN ('pending', 'completed', 'skipped', 'rest', 'not_scheduled')),
  planned_run_status TEXT NOT NULL DEFAULT 'not_scheduled'
    CHECK (planned_run_status IN ('pending', 'completed', 'skipped', 'rest', 'not_scheduled')),
  linked_workout_id UUID REFERENCES public.workout_logs(id) ON DELETE SET NULL,
  linked_run_id UUID REFERENCES public.run_logs(id) ON DELETE SET NULL,
  energy SMALLINT CHECK (energy IS NULL OR (energy BETWEEN 1 AND 5)),
  mood SMALLINT CHECK (mood IS NULL OR (mood BETWEEN 1 AND 5)),
  sleep_minutes INT CHECK (sleep_minutes IS NULL OR (sleep_minutes BETWEEN 0 AND 1440)),
  soreness SMALLINT CHECK (soreness IS NULL OR (soreness BETWEEN 1 AND 5)),
  calories INT CHECK (calories IS NULL OR (calories BETWEEN 0 AND 20000)),
  protein_g NUMERIC(6, 1) CHECK (protein_g IS NULL OR (protein_g >= 0 AND protein_g <= 1000)),
  reflection TEXT,
  checklist_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, date)
);

CREATE INDEX IF NOT EXISTS idx_daily_logs_user_date ON public.daily_logs(user_id, date DESC);

-- ---------------------------------------------------------------------------
-- 8. Body measurements & private progress photos
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.body_measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  measured_at TIMESTAMPTZ,
  weight_kg NUMERIC(6, 2) CHECK (weight_kg IS NULL OR (weight_kg > 10 AND weight_kg <= 400)),
  waist_cm NUMERIC(5, 2) CHECK (waist_cm IS NULL OR (waist_cm > 20 AND waist_cm <= 250)),
  chest_cm NUMERIC(5, 2) CHECK (chest_cm IS NULL OR (chest_cm > 30 AND chest_cm <= 250)),
  arm_relaxed_cm NUMERIC(5, 2) CHECK (arm_relaxed_cm IS NULL OR (arm_relaxed_cm > 10 AND arm_relaxed_cm <= 100)),
  arm_flexed_cm NUMERIC(5, 2) CHECK (arm_flexed_cm IS NULL OR (arm_flexed_cm > 10 AND arm_flexed_cm <= 100)),
  thigh_cm NUMERIC(5, 2) CHECK (thigh_cm IS NULL OR (thigh_cm > 15 AND thigh_cm <= 150)),
  calf_cm NUMERIC(5, 2) CHECK (calf_cm IS NULL OR (calf_cm > 10 AND calf_cm <= 100)),
  neck_cm NUMERIC(5, 2) CHECK (neck_cm IS NULL OR (neck_cm > 15 AND neck_cm <= 100)),
  body_fat_pct NUMERIC(4, 2) CHECK (body_fat_pct IS NULL OR (body_fat_pct > 1 AND body_fat_pct <= 70)),
  body_fat_method TEXT,
  notes TEXT,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, date)
);

CREATE INDEX IF NOT EXISTS idx_body_measurements_user_date ON public.body_measurements(user_id, date DESC);

CREATE TABLE IF NOT EXISTS public.progress_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  pose TEXT NOT NULL DEFAULT 'front' CHECK (pose IN ('front', 'side', 'back', 'other')),
  file_size_bytes INT,
  mime_type TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_progress_photos_user_date ON public.progress_photos(user_id, date DESC);

-- ---------------------------------------------------------------------------
-- 9. Career tracking (highest priority)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.career_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_year INT NOT NULL DEFAULT 2027 CHECK (goal_year BETWEEN 2020 AND 2100),
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'other' CHECK (category IN (
    'dsa', 'competitive_programming', 'core_cs', 'lld', 'hld', 'project',
    'internship', 'job_application', 'oa', 'interview', 'coursework', 'other'
  )),
  target_date DATE,
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'blocked', 'completed', 'paused', 'dropped')),
  priority TEXT NOT NULL DEFAULT 'high' CHECK (priority IN ('high', 'medium', 'low')),
  is_aspiration BOOLEAN NOT NULL DEFAULT false,
  completed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.career_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id UUID REFERENCES public.career_goals(id) ON DELETE SET NULL,
  parent_task_id UUID REFERENCES public.career_tasks(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'other' CHECK (category IN (
    'dsa', 'competitive_programming', 'core_cs', 'lld', 'hld', 'project',
    'internship', 'job_application', 'oa', 'interview', 'coursework', 'other'
  )),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'blocked', 'completed', 'dropped')),
  estimated_minutes INT CHECK (estimated_minutes IS NULL OR estimated_minutes > 0),
  actual_minutes INT CHECK (actual_minutes IS NULL OR actual_minutes >= 0),
  completed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_career_tasks_user_due ON public.career_tasks(user_id, due_date);

CREATE TABLE IF NOT EXISTS public.career_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration_s INT NOT NULL CHECK (duration_s > 0 AND duration_s <= 86400),
  category TEXT NOT NULL DEFAULT 'other' CHECK (category IN (
    'dsa', 'competitive_programming', 'core_cs', 'lld', 'hld', 'project',
    'internship', 'job_application', 'oa', 'interview', 'coursework', 'other'
  )),
  topic TEXT NOT NULL,
  goal_id UUID REFERENCES public.career_goals(id) ON DELETE SET NULL,
  task_id UUID REFERENCES public.career_tasks(id) ON DELETE SET NULL,
  outcome TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_career_sessions_user_date ON public.career_sessions(user_id, date DESC);

CREATE TABLE IF NOT EXISTS public.dsa_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  platform TEXT NOT NULL,
  problem_title TEXT NOT NULL,
  problem_url TEXT,
  difficulty TEXT CHECK (difficulty IN ('easy', 'medium', 'hard', 'unrated')),
  topic TEXT,
  result TEXT NOT NULL DEFAULT 'attempted' CHECK (result IN ('solved', 'solved_with_hints', 'attempted', 'reviewed', 'unsolved')),
  time_minutes INT CHECK (time_minutes IS NULL OR time_minutes > 0),
  hints_used BOOLEAN NOT NULL DEFAULT false,
  revisit_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.contest_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  platform TEXT NOT NULL,
  contest_name TEXT NOT NULL,
  contest_url TEXT,
  rating_before INT,
  rating_after INT,
  rank INT CHECK (rank IS NULL OR rank > 0),
  problems_solved INT CHECK (problems_solved IS NULL OR problems_solved >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.application_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  job_url TEXT,
  date_applied DATE NOT NULL,
  current_stage TEXT,
  status TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('saved', 'applied', 'oa', 'interview', 'offer', 'rejected', 'withdrawn', 'ghosted')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.assessment_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  application_id UUID REFERENCES public.application_logs(id) ON DELETE SET NULL,
  company TEXT NOT NULL,
  role TEXT,
  date DATE NOT NULL,
  stage TEXT NOT NULL,
  result TEXT CHECK (result IN ('pending', 'passed', 'failed', 'cancelled', 'no_response')),
  score TEXT,
  feedback TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Persistent focus timer across devices/refreshes
CREATE TABLE IF NOT EXISTS public.focus_timers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  category TEXT NOT NULL DEFAULT 'dsa',
  topic TEXT NOT NULL DEFAULT '',
  goal_id UUID REFERENCES public.career_goals(id) ON DELETE SET NULL,
  task_id UUID REFERENCES public.career_tasks(id) ON DELETE SET NULL,
  is_running BOOLEAN NOT NULL DEFAULT false,
  started_at TIMESTAMPTZ,
  accumulated_s INT NOT NULL DEFAULT 0 CHECK (accumulated_s >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 10. Experiences: Group trips (2/year) & Swimming milestones
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_year INT NOT NULL DEFAULT 2027 CHECK (goal_year BETWEEN 2020 AND 2100),
  title TEXT NOT NULL,
  destination TEXT,
  start_date DATE,
  end_date DATE,
  participants TEXT,
  estimated_cost NUMERIC(12, 2) CHECK (estimated_cost IS NULL OR estimated_cost >= 0),
  actual_cost NUMERIC(12, 2) CHECK (actual_cost IS NULL OR actual_cost >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'idea' CHECK (status IN ('idea', 'planned', 'booked', 'completed', 'cancelled')),
  links JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS public.swimming_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_year INT NOT NULL DEFAULT 2027 CHECK (goal_year BETWEEN 2020 AND 2100),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'not_feasible', 'completed')),
  completed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, goal_year)
);

CREATE TABLE IF NOT EXISTS public.swimming_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_year INT NOT NULL DEFAULT 2027 CHECK (goal_year BETWEEN 2020 AND 2100),
  position INT NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed', 'paused', 'not_feasible')),
  achieved_date DATE,
  evidence_notes TEXT,
  is_final_goal BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 11. Manual reviews (calculated stats are always derived live from records)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.weekly_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  week_end DATE NOT NULL,
  went_well TEXT,
  did_not_go_well TEXT,
  change_next_week TEXT,
  recovery_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, week_start),
  CHECK (week_end >= week_start)
);

CREATE TABLE IF NOT EXISTS public.monthly_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  year INT NOT NULL CHECK (year BETWEEN 2020 AND 2100),
  month SMALLINT NOT NULL CHECK (month BETWEEN 1 AND 12),
  notes TEXT,
  next_month_focus TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, year, month)
);

-- ---------------------------------------------------------------------------
-- 12. Future-compatible activity sources & import audit trail
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activity_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('health_connect', 'samsung_health', 'strava', 'csv', 'other')),
  label TEXT NOT NULL,
  is_connected BOOLEAN NOT NULL DEFAULT false,
  last_synced_at TIMESTAMPTZ,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider)
);

CREATE TABLE IF NOT EXISTS public.import_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  dataset TEXT NOT NULL,
  file_name TEXT,
  row_count INT NOT NULL DEFAULT 0,
  inserted_count INT NOT NULL DEFAULT 0,
  updated_count INT NOT NULL DEFAULT 0,
  skipped_count INT NOT NULL DEFAULT 0,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Attach updated_at triggers + strict RLS to every user-owned table
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
  tables TEXT[] := ARRAY[
    'user_settings',
    'goal_years',
    'goals',
    'weekly_schedule_slots',
    'schedule_exceptions',
    'workout_templates',
    'workout_logs',
    'workout_exercises',
    'workout_sets',
    'tested_prs',
    'run_logs',
    'race_goal_proofs',
    'step_logs',
    'daily_logs',
    'body_measurements',
    'progress_photos',
    'career_goals',
    'career_tasks',
    'career_sessions',
    'dsa_logs',
    'contest_logs',
    'application_logs',
    'assessment_logs',
    'focus_timers',
    'trips',
    'swimming_status',
    'swimming_milestones',
    'weekly_reviews',
    'monthly_reviews',
    'activity_sources'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();',
      tbl, tbl
    );
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "%I_owner_all" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "%I_owner_all" ON public.%I FOR ALL USING (auth.uid() = user_id AND public.is_allowed_owner()) WITH CHECK (auth.uid() = user_id AND public.is_allowed_owner());',
      tbl, tbl
    );
  END LOOP;
END;
$$;

-- import_records has no updated_at, still strictly RLS protected
ALTER TABLE public.import_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "import_records_owner_all" ON public.import_records;
CREATE POLICY "import_records_owner_all"
  ON public.import_records FOR ALL
  USING (auth.uid() = user_id AND public.is_allowed_owner())
  WITH CHECK (auth.uid() = user_id AND public.is_allowed_owner());

-- ---------------------------------------------------------------------------
-- Private Storage bucket for optional progress photos (never public)
-- Path convention: {user_id}/{yyyy-mm-dd}/{uuid}.{ext}
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'progress-photos',
  'progress-photos',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "progress_photos_select_own" ON storage.objects;
CREATE POLICY "progress_photos_select_own"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'progress-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
    AND public.is_allowed_owner()
  );

DROP POLICY IF EXISTS "progress_photos_insert_own" ON storage.objects;
CREATE POLICY "progress_photos_insert_own"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'progress-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
    AND public.is_allowed_owner()
  );

DROP POLICY IF EXISTS "progress_photos_delete_own" ON storage.objects;
CREATE POLICY "progress_photos_delete_own"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'progress-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
    AND public.is_allowed_owner()
  );
