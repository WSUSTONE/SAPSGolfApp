-- =============================================================================
-- Fix get_player_match_by_id RPC
--
-- The pre-existing function referenced pm.tee_id (old column name) rather than
-- pm.player_tee_id (current column name), causing tee_id to return NULL.
-- A NULL tee_id causes getCourseHoles to find no holes for the match.
--
-- This replaces the function with a correct definition that:
--   • Maps player_tee_id  → tee_id   (the field usePlayerMatchData reads)
--   • Joins matches, players, teams, and courses to return all fields
--     required by the PlayerMatchExtended interface
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_player_match_by_id(
  p_player_match_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'id',                       pm.id,
    'match_id',                 pm.match_id,
    'player_id',                pm.player_id,
    'opponent_id',              pm.opponent_id,
    'tee_time',                 pm.tee_time,
    -- player_tee_id is exposed as tee_id (the field the client reads)
    'tee_id',                   pm.player_tee_id,
    'player_tee_id',            pm.player_tee_id,
    'opponent_tee_id',          pm.opponent_tee_id,
    'position',                 pm.position,
    'nine_played',              pm.nine_played,
    'gross_score',              pm.gross_score,
    'net_score',                pm.net_score,
    'points',                   pm.points,
    'opponent_gross_score',     pm.opponent_gross_score,
    'opponent_net_score',       pm.opponent_net_score,
    'opponent_points',          pm.opponent_points,
    'player_handicap',          pm.player_handicap,
    'opponent_handicap',        pm.opponent_handicap,
    'player_absent',            pm.player_absent,
    'opponent_absent',          pm.opponent_absent,
    'status',                   pm.status,
    'created_at',               pm.created_at,
    'updated_at',               pm.updated_at,
    -- from matches
    'date',                     m.date,
    'week_number',              m.week_number,
    'course_id',                m.course_id,
    -- player / opponent names
    'player_name',              p_player.name,
    'opponent_name',            p_opp.name,
    -- course name
    'course_name',              c.name,
    -- team for this player (home or away depending on which side they are)
    'team_id',                  COALESCE(th.id, ta.id),
    'team_name',                COALESCE(th.name, ta.name),
    -- opponent team
    'opponent_team_id',         COALESCE(ta.id, th.id),
    'opponent_team_name',       COALESCE(ta.name, th.name)
  )
  INTO v_result
  FROM public.player_matches pm
  JOIN public.matches       m         ON m.id         = pm.match_id
  JOIN public.players       p_player  ON p_player.id  = pm.player_id
  JOIN public.players       p_opp     ON p_opp.id     = pm.opponent_id
  JOIN public.courses       c         ON c.id         = m.course_id
  -- resolve which team the player belongs to (home or away)
  LEFT JOIN public.team_players tp_home ON tp_home.player_id = pm.player_id
                                       AND tp_home.team_id   = m.home_team_id
  LEFT JOIN public.teams        th       ON th.id             = m.home_team_id
                                       AND tp_home.player_id IS NOT NULL
  LEFT JOIN public.teams        ta       ON ta.id             = m.away_team_id
  WHERE pm.id = p_player_match_id;

  RETURN v_result;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_match_by_id(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_match_by_id(uuid) TO anon;
