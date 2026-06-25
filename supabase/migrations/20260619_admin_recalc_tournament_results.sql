-- =============================================================================
-- admin_recalc_tournament_results — backfill / re-run the aggregator for
-- every (round, player) pair in a tournament.
--
-- Used in two scenarios:
--   1. Right after deploying 20260619_tournament_index_pipeline_fix.sql —
--      existing tournaments need their tournament_round_results rebuilt so
--      their differentials enter the pool (the old trigger never wrote them).
--   2. After flipping tournaments.exclude_from_index or
--      tournament_rounds.exclude_from_index on a finished tournament —
--      the trigger naturally fires when new scores arrive, but for a closed
--      tournament an admin needs to ask for the recompute explicitly.
--
-- Implementation note: we touch every tournament_scores row so the existing
-- AFTER UPDATE trigger does the work. The UPDATE is a no-op assignment
-- (`updated_at = updated_at`) chosen because it always fires the trigger
-- without altering any visible state. Cheap, idempotent, no duplicate logic.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_recalc_tournament_results(
  p_tournament_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_player_id uuid;
  v_is_admin         boolean := false;
  v_touched_scores   integer := 0;
  v_result_rows      integer;
BEGIN
  -- Admin gate — same pattern as the horse-race helper.
  SELECT player_id INTO v_caller_player_id
    FROM public.player_auth_mappings
   WHERE auth_user_id = auth.uid()
   LIMIT 1;
  IF v_caller_player_id IS NOT NULL THEN
    SELECT public.is_admin(v_caller_player_id) INTO v_is_admin;
  END IF;
  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Only admins can recalculate tournament results';
  END IF;

  -- Sanity check
  IF NOT EXISTS (SELECT 1 FROM public.tournaments WHERE id = p_tournament_id) THEN
    RAISE EXCEPTION 'Tournament not found: %', p_tournament_id;
  END IF;

  -- Re-fire the aggregator trigger on every score row for this tournament.
  -- updated_at = updated_at is intentional: it changes nothing visible but
  -- counts as an UPDATE so AFTER UPDATE FOR EACH ROW fires.
  WITH touched AS (
    UPDATE public.tournament_scores ts
       SET updated_at = ts.updated_at
     WHERE ts.tournament_id = p_tournament_id
     RETURNING 1
  )
  SELECT COUNT(*) INTO v_touched_scores FROM touched;

  -- Also re-evaluate index for every player who had results in this tournament,
  -- in case the recompute changed differential availability.
  PERFORM public.update_player_index_combined(player_id)
     FROM (
       SELECT DISTINCT player_id
         FROM public.tournament_round_results
        WHERE tournament_id = p_tournament_id
     ) AS players;

  SELECT COUNT(*) INTO v_result_rows
    FROM public.tournament_round_results
   WHERE tournament_id = p_tournament_id;

  RETURN jsonb_build_object(
    'success',         true,
    'tournament_id',   p_tournament_id,
    'scores_touched',  v_touched_scores,
    'result_rows',     v_result_rows
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_recalc_tournament_results(uuid) TO authenticated;
