-- Manual SQL verification checklist for RLS & Owner Isolation.
-- Run inside Supabase SQL Editor ONLY in a staging/test project or roll back at the end.

BEGIN;

-- 1. Verify RLS is enabled on every public table in this schema
SELECT
  tablename,
  rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- 2. Verify policies exist on every public table
SELECT
  tablename,
  policyname,
  cmd
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- 3. Verify storage bucket 'progress-photos' is private (public = false)
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id = 'progress-photos';

-- 4. Verify unique constraints prevent duplicate daily steps per user/date/source
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'public.step_logs'::regclass;

-- 5. Verify check constraints on run_logs (distance_m > 0, elapsed_time_s > 0)
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'public.run_logs'::regclass;

ROLLBACK;
