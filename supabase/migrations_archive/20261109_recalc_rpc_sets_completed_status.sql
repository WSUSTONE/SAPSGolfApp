-- admin_recalc_tournament_results now also sets status = 'completed' on the
-- tournament. Previously the web called a separate table UPDATE which could
-- be silently blocked by RLS (Supabase returns error:null with 0 rows when
-- a policy denies an UPDATE). Moving the status write inside the SECURITY
-- DEFINER function guarantees it executes with elevated privileges.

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

  -- Mark the tournament as completed (bypasses RLS via SECURITY DEFINER).
  UPDATE public.tournaments
     SET status = 'completed'
   WHERE id = p_tournament_id;

  -- Re-fire the aggregator trigger on every score row so round results are
  -- up-to-date before we refresh player indexes.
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
