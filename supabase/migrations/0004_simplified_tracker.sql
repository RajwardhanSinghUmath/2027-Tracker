-- Simplified Tracker v2:
-- 1. weekly_session_items: Mon–Sun PPLPP + 3 priority runs checklist with easy per-week day rescheduling/swapping.
-- 2. daily_study_logs: single exact study hours entry per date (no subjects clutter).
-- Reuses existing tested_prs, race_goal_proofs, and body_measurements tables with full RLS.

CREATE TABLE IF NOT EXISTS public.weekly_session_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_start DATE NOT NULL, -- Monday of the week (YYYY-MM-DD, Asia/Kolkata)
  kind TEXT NOT NULL CHECK (kind IN ('lift', 'run')),
  session_key TEXT NOT NULL, -- push_1, pull_1, legs, push_2, pull_2, threshold, intervals, long
  label TEXT NOT NULL,
  scheduled_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'skipped')),
  completed_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, week_start, session_key)
);

CREATE INDEX IF NOT EXISTS idx_weekly_session_items_user_week
  ON public.weekly_session_items(user_id, week_start);
CREATE INDEX IF NOT EXISTS idx_weekly_session_items_user_sched
  ON public.weekly_session_items(user_id, scheduled_date);

CREATE TABLE IF NOT EXISTS public.daily_study_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  hours NUMERIC(5, 2) NOT NULL CHECK (hours >= 0 AND hours <= 24),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, date)
);

CREATE INDEX IF NOT EXISTS idx_daily_study_logs_user_date
  ON public.daily_study_logs(user_id, date DESC);

-- Triggers & strict owner-only RLS
DROP TRIGGER IF EXISTS trg_weekly_session_items_updated_at ON public.weekly_session_items;
CREATE TRIGGER trg_weekly_session_items_updated_at
  BEFORE UPDATE ON public.weekly_session_items
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_daily_study_logs_updated_at ON public.daily_study_logs;
CREATE TRIGGER trg_daily_study_logs_updated_at
  BEFORE UPDATE ON public.daily_study_logs
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.weekly_session_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "weekly_session_items_owner_all" ON public.weekly_session_items;
CREATE POLICY "weekly_session_items_owner_all"
  ON public.weekly_session_items FOR ALL
  USING (auth.uid() = user_id AND public.is_allowed_owner())
  WITH CHECK (auth.uid() = user_id AND public.is_allowed_owner());

ALTER TABLE public.daily_study_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "daily_study_logs_owner_all" ON public.daily_study_logs;
CREATE POLICY "daily_study_logs_owner_all"
  ON public.daily_study_logs FOR ALL
  USING (auth.uid() = user_id AND public.is_allowed_owner())
  WITH CHECK (auth.uid() = user_id AND public.is_allowed_owner());
