-- =============================================================================
-- finalize_best_ball_match: lock in a best-ball match's result.
--
-- Points aren't stored per-hole — they're computed live by
-- get_best_ball_match_result from the saved gross scores. Finalizing writes the
-- two TEAM totals (each side's sum of its 3 pair results, max 36) into
-- matches.home_team_score / away_team_score and marks the match completed, so it
-- shows a final "X - Y" result and stops reading as "in progress". The result is
-- still recomputable if scores are later edited (admin re-finalize).
--
-- Any member of either team (or an admin) may finalize.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.finalize_best_ball_match(p_match_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller     uuid;
  v_is_admin   boolean := false;
  v_allowed    boolean;
  v_result     jsonb;
  v_home_total numeric;
  v_away_total numeric;
BEGIN
  SELECT player_id INTO v_caller FROM public.player_auth_mappings WHERE auth_user_id = auth.uid() LIMIT 1;
  IF v_caller IS NOT NULL THEN SELECT public.is_admin(v_caller) INTO v_is_admin; END IF;

  SELECT v_is_admin OR EXISTS (
    SELECT 1 FROM public.matches m
      JOIN public.team_players tp ON tp.team_id IN (m.home_team_id, m.away_team_id)
     WHERE m.id = p_match_id AND tp.player_id = v_caller
  ) INTO v_allowed;
  IF NOT COALESCE(v_allowed, false) THEN RAISE EXCEPTION 'Not authorized to finalize this match'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.matches WHERE id = p_match_id AND is_best_ball = true) THEN
    RAISE EXCEPTION 'Match is not a best-ball match';
  END IF;

  v_result := public.get_best_ball_match_result(p_match_id);
  v_home_total := COALESCE((v_result->>'home_total')::numeric, 0);
  v_away_total := COALESCE((v_result->>'away_total')::numeric, 0);

  UPDATE public.matches
     SET home_team_score = v_home_total,
         away_team_score = v_away_total,
         status          = 'completed',
         updated_at      = now()
   WHERE id = p_match_id;

  RETURN jsonb_build_object('success', true,
    'home_total', v_home_total, 'away_total', v_away_total, 'result', v_result);
END;
$$;

GRANT EXECUTE ON FUNCTION public.finalize_best_ball_match(uuid) TO authenticated;
