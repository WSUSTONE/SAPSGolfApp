-- =============================================================================
-- get_player_best_ball_matchups: the caller's best-ball matches this season,
-- so the mobile/web dashboard can surface a "enter your best-ball scores" entry
-- point.
--
-- Best-ball games are now REAL matches (is_best_ball = true) scored via the
-- standard scorecard into the `scores` table. This function returns the real
-- match_id + player_match_id so the frontend can navigate to the normal
-- ScoringScreen / MatchDetails instead of a separate best-ball scorecard.
--
-- Old dead functions from the retired best_ball_scores system are dropped.
-- =============================================================================

-- Drop retired functions that wrote to / read from the old best_ball_scores table
DROP FUNCTION IF EXISTS public.save_best_ball_score(uuid, uuid, integer, integer, numeric);
DROP FUNCTION IF EXISTS public.get_best_ball_matchup_result(uuid);
DROP FUNCTION IF EXISTS public.get_best_ball_scorecard(uuid);

CREATE OR REPLACE FUNCTION public.get_player_best_ball_matchups()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pid    uuid;
  v_season uuid;
  v_w1     integer;
  v_result jsonb;
BEGIN
  SELECT player_id INTO v_pid FROM public.player_auth_mappings WHERE auth_user_id = auth.uid() LIMIT 1;
  IF v_pid IS NULL THEN RETURN jsonb_build_object('exists', false); END IF;

  v_season := (SELECT id FROM public.seasons WHERE is_active = true LIMIT 1);
  IF v_season IS NULL THEN RETURN jsonb_build_object('exists', false); END IF;
  SELECT playoff_start_week INTO v_w1 FROM public.seasons WHERE id = v_season;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'match_id', m.id,
           'player_match_id', pm.id,
           'week', m.week_number,
           'status', m.status,
           'my_team_id', mine.team_id,
           'my_team_name', mt.name,
           'opponent_team_name', ot.name,
           'course_id', m.course_id,
           'date', m.date,
           'nine_played', pm.nine_played,
           'pairing_set', CASE WHEN m.week_number <= COALESCE(v_w1, m.week_number) THEN 1 ELSE 2 END
         ) ORDER BY m.week_number), '[]'::jsonb)
    INTO v_result
    FROM public.matches m
    JOIN public.player_matches pm ON pm.match_id = m.id AND pm.player_id = v_pid
    JOIN LATERAL (
      SELECT CASE WHEN m.home_team_id IN (SELECT team_id FROM public.team_players WHERE player_id = v_pid)
                  THEN m.home_team_id
                  ELSE m.away_team_id END AS team_id
    ) mine ON true
    JOIN public.teams mt ON mt.id = mine.team_id
    JOIN public.teams ot ON ot.id = CASE WHEN mine.team_id = m.home_team_id THEN m.away_team_id ELSE m.home_team_id END
   WHERE m.season_id = v_season AND m.is_best_ball = true;

  RETURN jsonb_build_object('exists', jsonb_array_length(v_result) > 0, 'matchups', v_result);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_best_ball_matchups() TO authenticated;
