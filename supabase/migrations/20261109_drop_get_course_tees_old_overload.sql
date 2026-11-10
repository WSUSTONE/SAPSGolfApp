-- 20261109_fix_get_course_tees_gender.sql used CREATE OR REPLACE to add a
-- p_gender parameter with a default of 'men'. PostgreSQL treats different
-- parameter lists as different functions, so the old get_course_tees(uuid)
-- overload still exists. Callers that pass only p_course_id resolve to the
-- exact-match (uuid) overload and never hit the gender filter.
--
-- Drop the old signature so all callers fall through to the new
-- get_course_tees(uuid, text) with DEFAULT 'men'.

DROP FUNCTION IF EXISTS public.get_course_tees(uuid);
