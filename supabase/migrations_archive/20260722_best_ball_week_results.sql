-- =============================================================================
-- get_best_ball_week_results: per-match 3-pair breakdown for a week's best-ball
-- matches (real is_best_ball matches), so the Playoffs page can show each
-- matchup's pair results + team totals + winner, complementing the money board.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_best_ball_week_results(
  p_season_id uuid DEFAULT NULL,
  p_week      integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season uuid; v_w1 integer; v_week integer; v_result jsonb;
BEGIN
  v_season := COALESCE(p_season_id, (SELECT id FROM public.seasons WHERE is_active = true LIMIT 1));
  IF v_season IS NULL THEN RETURN jsonb_build_object('exists', false, 'reason', 'No active season'); END IF;
  SELECT playoff_start_week INTO v_w1 FROM public.seasons WHERE id = v_season;
  v_week := COALESCE(p_week, v_w1);

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'match_id', m.id,
           'status', m.status,
           'home_team_id', m.home_team_id, 'home_team_name', ht.name,
           'away_team_id', m.away_team_id, 'away_team_name', at.name,
           'result', public.get_best_ball_match_result(m.id)
         ) ORDER BY ht.name), '[]'::jsonb)
    INTO v_result
    FROM public.matches m
    JOIN public.teams ht ON ht.id = m.home_team_id
    JOIN public.teams at ON at.id = m.away_team_id
   WHERE m.season_id = v_season AND m.week_number = v_week AND m.is_best_ball = true;

  RETURN jsonb_build_object('exists', true, 'season_id', v_season, 'week', v_week,
    'week_one', v_w1, 'week_two', v_w1 + 1, 'matches', v_result);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_best_ball_week_results(uuid, integer) TO authenticated;
