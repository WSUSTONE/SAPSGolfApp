-- Drop the 10-parameter overload of update_player_match_totals (which includes
-- p_status text). It was created directly in Supabase and left a second overload
-- alongside the canonical 9-parameter version, causing "could not choose best
-- candidate function" errors when calling without p_status.
--
-- The 9-parameter version (without p_status, hardcoded status='completed') is the
-- one our app uses and is already defined correctly in
-- 20260421_allow_opponent_to_complete_match.sql.

DROP FUNCTION IF EXISTS public.update_player_match_totals(
  uuid, integer, integer, integer, integer, numeric, numeric, boolean, boolean, text
);
