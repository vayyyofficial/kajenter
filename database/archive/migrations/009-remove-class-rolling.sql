-- DRAFT ONLY — Class Rolling removal.
-- Do not apply to Production until the exact live dependencies have been
-- reviewed and a restorable backup has been created and verified.
-- This migration intentionally uses no CASCADE. Unexpected dependencies must
-- stop the migration for manual review.

BEGIN;

-- Remove only the known Rolling cron schedules that invoke the Rolling RPC.
DO $$
DECLARE
  target_job record;
BEGIN
  IF to_regclass('cron.job') IS NOT NULL
     AND to_regprocedure('cron.unschedule(bigint)') IS NOT NULL THEN
    FOR target_job IN
      SELECT jobid
      FROM cron.job
      WHERE jobname IN ('classrolling-weekly-reroll', 'seatflow-weekly-reroll')
        AND command ILIKE '%cron_execute_weekly_reroll%'
    LOOP
      PERFORM cron.unschedule(target_job.jobid);
    END LOOP;
  END IF;
END
$$;

-- Remove member synchronization hooks added for the Rolling UUID bridge.
DROP TRIGGER IF EXISTS members_sync_rolling_student_link ON public.members;
DROP TRIGGER IF EXISTS members_archive_rolling_student_link ON public.members;
DROP FUNCTION IF EXISTS public.sync_rolling_student_link();

-- Drop Rolling RPCs before the relations they reference.
DROP FUNCTION IF EXISTS public.cron_execute_weekly_reroll();
DROP FUNCTION IF EXISTS public.execute_seating_reroll(text, text);
DROP FUNCTION IF EXISTS public.get_active_seating();
DROP FUNCTION IF EXISTS public.save_classroom_layout(uuid, jsonb);

-- Remove Rolling relations from Supabase Realtime before dropping them.
DO $$
DECLARE
  target_table text;
  rolling_tables text[] := ARRAY[
    'students', 'rolling_student_links', 'classroom_layouts', 'seats',
    'seating_periods', 'seating_assignments', 'reroll_history',
    'saved_class_groups'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH target_table IN ARRAY rolling_tables LOOP
      IF EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = target_table
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I', target_table);
      END IF;
    END LOOP;
  END IF;
END
$$;

-- students may be the original physical table or the compatibility view
-- created by legacy migration 005. Detect its actual object type explicitly.
DO $$
DECLARE
  relation_kind "char";
BEGIN
  SELECT c.relkind INTO relation_kind
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = 'students';

  IF relation_kind = 'v' THEN
    DROP VIEW public.students;
  ELSIF relation_kind = 'm' THEN
    DROP MATERIALIZED VIEW public.students;
  ELSIF relation_kind NOT IN ('r', 'p') AND relation_kind IS NOT NULL THEN
    RAISE EXCEPTION 'Unexpected public.students object type (%); inspect manually.', relation_kind;
  END IF;
END
$$;

-- Drop child relations before parents. Without CASCADE, any unknown dependency
-- aborts and rolls back this transaction rather than deleting other objects.
DROP TABLE IF EXISTS public.seating_assignments;
DROP TABLE IF EXISTS public.reroll_history;
DROP TABLE IF EXISTS public.saved_class_groups;
DROP TABLE IF EXISTS public.students;
DROP TABLE IF EXISTS public.seating_periods;
DROP TABLE IF EXISTS public.seats;
DROP TABLE IF EXISTS public.rolling_student_links;
DROP TABLE IF EXISTS public.classroom_layouts;

-- These two archive relations were created only by the Rolling normalization
-- migration. Keep the shared archive schema and all other archived tables.
DROP TABLE IF EXISTS archive.rolling_student_deleted_members;
DROP TABLE IF EXISTS archive.rolling_student_identity_backup;

COMMIT;
