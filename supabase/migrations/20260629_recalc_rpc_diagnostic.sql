-- Add differential_rows to admin_recalc_tournament_results return value so
-- admins can see not just that round-result rows were written, but how many
-- of them carry a computed differential (the number that actually feed into
-- player indexes). A result_rows > 0 / differential_rows = 0 situation
-- points to missing tee rating/slope on the course or a num_holes mismatch.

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
  v_differential_rows integer;
BEGIN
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

  IF NOT EXISTS (SELECT 1 FROM public.tournaments WHERE id = p_tournament_id) THEN
    RAISE EXCEPTION 'Tournament not found: %', p_tournament_id;
  END IF;

  -- Re-fire the aggregator trigger on every score row. updated_at = updated_at
  -- assigns the same value but is still an UPDATE, so AFTER UPDATE FOR EACH ROW
  -- triggers fire and trg_upsert_tournament_round_result re-aggregates each row.
  WITH touched AS (
    UPDATE public.tournament_scores ts
       SET updated_at = ts.updated_at
     WHERE ts.tournament_id = p_tournament_id
     RETURNING 1
  )
  SELECT COUNT(*) INTO v_touched_scores FROM touched;

  -- Refresh indexes for every player whose round results changed.
  PERFORM public.update_player_index_combined(player_id)
     FROM (
       SELECT DISTINCT player_id
         FROM public.tournament_round_results
        WHERE tournament_id = p_tournament_id
     ) AS players;

  SELECT COUNT(*) INTO v_result_rows
    FROM public.tournament_round_results
   WHERE tournament_id = p_tournament_id;

  SELECT COUNT(*) INTO v_differential_rows
    FROM public.tournament_round_results
   WHERE tournament_id  = p_tournament_id
     AND differential   IS NOT NULL;

  RETURN jsonb_build_object(
    'success',            true,
    'tournament_id',      p_tournament_id,
    'scores_touched',     v_touched_scores,
    'result_rows',        v_result_rows,
    'differential_rows',  v_differential_rows
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_recalc_tournament_results(uuid) TO authenticated;
