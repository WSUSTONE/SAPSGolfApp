-- Add jsonb_object_length(jsonb) helper
--
-- PostgreSQL ships jsonb_array_length() but has NO object equivalent. Several
-- objects in this codebase call jsonb_object_length(jsonb) to count the keys in
-- a hole_scores object:
--   • submit_playing_group        (20260505_playing_group_submit_rpc.sql,
--                                   20260618_fix_course_handicap_in_rpcs.sql)
--   • the tournament-index pipeline function fired by the AFTER INSERT/UPDATE
--     trigger on tournament_scores (20260619_tournament_index_pipeline_fix.sql)
--
-- This helper had been created out-of-band on the primary project (like the
-- tournament_scores table itself) and so was never captured in migrations. On
-- projects missing it, every best-ball score write fails with
-- 42883 "function jsonb_object_length(jsonb) does not exist" — the trigger
-- aborts the upsert transaction. Defining it here keeps every environment in sync.

CREATE OR REPLACE FUNCTION public.jsonb_object_length(j jsonb)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN j IS NULL                     THEN 0
    WHEN jsonb_typeof(j) = 'object'    THEN (SELECT count(*)::int FROM jsonb_object_keys(j))
    ELSE 0
  END;
$$;

GRANT EXECUTE ON FUNCTION public.jsonb_object_length(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.jsonb_object_length(jsonb) TO anon;
GRANT EXECUTE ON FUNCTION public.jsonb_object_length(jsonb) TO service_role;
