-- Idempotent default configuration seed for the authenticated owner.
-- Seeds ONLY user targets, editable schedule, and editable swimming milestones.
-- NEVER seeds fabricated steps, runs, weights, workouts, or career logs.

CREATE OR REPLACE FUNCTION public.seed_user_defaults(p_year INT DEFAULT 2027)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_allowed_owner() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- User settings
  INSERT INTO public.user_settings (user_id, timezone, active_goal_year, daily_step_target, distance_unit, weight_unit, initialized_at)
  VALUES (v_uid, 'Asia/Kolkata', p_year, 15000, 'km', 'kg', now())
  ON CONFLICT (user_id) DO NOTHING;

  -- Active goal year
  INSERT INTO public.goal_years (user_id, year, label, is_active, notes)
  VALUES (v_uid, p_year, p_year::text || ' Goals', true, 'Configurable goal year')
  ON CONFLICT (user_id, year) DO NOTHING;

  -- Core 2027 numerical & milestone targets (all editable)
  INSERT INTO public.goals (user_id, goal_year, category, key, title, target_numeric, target_unit, comparison, priority, notes)
  VALUES
    (v_uid, p_year, 'physique', 'body_weight_target', 'Target Body Weight', 70, 'kg', 'lte', 2, 'Aesthetic physique and muscle retention/gain while cutting toward 70 kg'),
    (v_uid, p_year, 'strength', 'bench_press_target', 'Bench Press Target', 80, 'kg', 'gte', 2, 'Verified working/tested 1RM tracked separately from estimated 1RM'),
    (v_uid, p_year, 'strength', 'squat_target', 'Squat Target', 100, 'kg', 'gte', 2, 'Verified working/tested 1RM tracked separately from estimated 1RM'),
    (v_uid, p_year, 'strength', 'deadlift_target', 'Deadlift Target', 130, 'kg', 'gte', 2, 'Verified working/tested 1RM tracked separately from estimated 1RM'),
    (v_uid, p_year, 'running', 'annual_run_distance', 'Annual Running Distance', 1000, 'km', 'gte', 3, 'Actual completed runs only; excludes planned runs'),
    (v_uid, p_year, 'running', 'run_5k_sub', '5K Under 25:00', 1500, 's', 'lt', 3, 'Strictly under 25:00 required'),
    (v_uid, p_year, 'running', 'run_10k_sub', '10K Under 60:00', 3600, 's', 'lt', 3, 'Strictly under 60:00 required'),
    (v_uid, p_year, 'running', 'run_hm_sub', 'Half Marathon Under 2:00:00', 7200, 's', 'lt', 3, 'Strictly under 2:00:00 required'),
    (v_uid, p_year, 'running', 'run_marathon_sub', 'Marathon Under 5:00:00', 18000, 's', 'lt', 3, 'Strictly under 5:00:00 required'),
    (v_uid, p_year, 'steps', 'daily_steps_target', 'Daily Steps Target', 15000, 'steps', 'gte', 2, 'Weekly target is 15,000 x 7 = 105,000 steps per full week'),
    (v_uid, p_year, 'experiences', 'group_trips_target', 'Two Group Trips', 2, 'trips', 'gte', 3, 'Counted only when marked completed'),
    (v_uid, p_year, 'experiences', 'learn_swimming', 'Learn Swimming', NULL, NULL, NULL, 4, 'Subject to practical pool/lesson access; can be paused without penalty')
  ON CONFLICT (user_id, goal_year, key) DO NOTHING;

  -- Suggested initial weekly schedule (fully editable, Mon=1 .. Sun=7)
  -- 5 lifting days (PPLPP) + 3 priority runs (Threshold, Intervals on push/pull, Sunday Long Run)
  INSERT INTO public.weekly_schedule_slots (user_id, day_of_week, is_rest_day, lift_type, lift_label, run_type, run_is_optional, notes)
  VALUES
    (v_uid, 1, false, 'push', 'Push', 'threshold', false, 'Quality threshold run paired with Push (editable)'),
    (v_uid, 2, false, 'pull', 'Pull', NULL, false, 'Pull day'),
    (v_uid, 3, false, 'legs', 'Legs', NULL, false, 'Legs day (no default quality run)'),
    (v_uid, 4, false, 'push', 'Push', 'intervals', false, 'Quality interval run paired with Push (editable)'),
    (v_uid, 5, false, 'pull', 'Pull', NULL, false, 'Pull day'),
    (v_uid, 6, true, NULL, NULL, 'easy', true, 'Rest / recovery; optional easy run only if recovery permits'),
    (v_uid, 7, false, NULL, NULL, 'long', false, 'Sunday priority long run')
  ON CONFLICT (user_id, day_of_week) DO NOTHING;

  -- Swimming goal status & 8 editable milestones (only if none exist for this year)
  INSERT INTO public.swimming_status (user_id, goal_year, status, notes)
  VALUES (v_uid, p_year, 'active', 'Editable: pause or mark not feasible if pool/lessons are unavailable.')
  ON CONFLICT (user_id, goal_year) DO NOTHING;

  IF NOT EXISTS (
    SELECT 1 FROM public.swimming_milestones WHERE user_id = v_uid AND goal_year = p_year
  ) THEN
    INSERT INTO public.swimming_milestones (user_id, goal_year, position, title, description, is_final_goal)
    VALUES
      (v_uid, p_year, 1, 'Find a feasible pool / lesson option', 'Confirm safe pool access, timing, and optional coaching.', false),
      (v_uid, p_year, 2, 'Water comfort and safe pool entry/exit', 'Comfortable standing, moving, and entering/exiting safely.', false),
      (v_uid, p_year, 3, 'Floating', 'Relaxed front and/or back float with support fading out.', false),
      (v_uid, p_year, 4, 'Controlled exhalation / breathing', 'Rhythmic exhale underwater and calm inhale above water.', false),
      (v_uid, p_year, 5, 'Kicking with support', 'Steady flutter kick with kickboard or wall support.', false),
      (v_uid, p_year, 6, 'Basic stroke technique', 'Coordinated arm pull, kick, and breathing in a basic stroke.', false),
      (v_uid, p_year, 7, 'Swim a continuous short distance', 'Swim a continuous short distance (e.g. 25 m) without stopping.', false),
      (v_uid, p_year, 8, 'Build continuous distance / confidence', 'Sustain comfortable continuous swimming with confidence.', true);
  END IF;

  -- Mark future-compatible external providers honestly as not connected
  INSERT INTO public.activity_sources (user_id, provider, label, is_connected, config)
  VALUES
    (v_uid, 'health_connect', 'Android Health Connect', false, '{"note":"Not yet connected. Use manual entry or CSV import."}'::jsonb),
    (v_uid, 'samsung_health', 'Samsung Health', false, '{"note":"Not yet connected. Use manual entry or CSV import."}'::jsonb),
    (v_uid, 'strava', 'Strava', false, '{"note":"Not yet connected. Link activities via URL on each run."}'::jsonb)
  ON CONFLICT (user_id, provider) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.seed_user_defaults(INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.seed_user_defaults(INT) TO authenticated;
