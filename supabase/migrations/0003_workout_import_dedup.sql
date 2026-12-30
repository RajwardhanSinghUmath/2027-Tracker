-- Adds optional source + external_id deduplication columns to workout_logs
-- so re-importing Hevy CSV exports never creates duplicate workouts.

ALTER TABLE public.workout_logs
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual', 'hevy_csv', 'csv_import', 'other')),
  ADD COLUMN IF NOT EXISTS external_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_workout_logs_dedup
  ON public.workout_logs(user_id, source, external_id)
  WHERE external_id IS NOT NULL;
