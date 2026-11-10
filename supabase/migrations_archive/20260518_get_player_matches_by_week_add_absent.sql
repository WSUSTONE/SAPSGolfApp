DROP FUNCTION get_player_matches_by_week(uuid,integer);
-- =============================================================================
-- Add player_absent and opponent_absent to get_player_matches_by_week
--
-- Score entry admin table needs these to visually highlight already-absent
-- players without requiring a second query.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_player_matches_by_week(
  p_season_id   uuid,
  p_week_number integer
)
RETURNS TABLE (
  id                uuid,
  match_id          uuid,
  week_number       integer,
  date              date,
  status            text,
  tee_time          text,
  nine_played       text,
  player_id         uuid,
  player_name       text,
  player_handicap   numeric,
  player_tee_name   text,
  player_absent     boolean,
  opponent_id       uuid,
  opponent_name     text,
  opponent_handicap numeric,
  opponent_tee_name text,
  opponent_absent   boolean,
  course_name       text,
  home_team_name    text,
  away_team_name    text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    pm.id,
    pm.match_id,
    m.week_number,
    m.date,
    COALESCE(pm.status, m.status)  AS status,
    pm.tee_time::text,
    pm.nine_played,
    pm.player_id,
    p_player.name                  AS player_name,
    pm.player_handicap,
    pt.name                        AS player_tee_name,
    pm.player_absent,
    pm.opponent_id,
    p_opp.name                     AS opponent_name,
    pm.opponent_handicap,
    ot.name                        AS opponent_tee_name,
    pm.opponent_absent,
    c.name                         AS course_name,
    ht.name                        AS home_team_name,
    at_team.name                   AS away_team_name
  FROM  public.player_matches pm
  JOIN  public.matches  m         ON m.id        = pm.match_id
  JOIN  public.players  p_player  ON p_player.id = pm.player_id
  LEFT  JOIN public.players  p_opp     ON p_opp.id       = pm.opponent_id
  JOIN  public.courses  c         ON c.id        = m.course_id
  LEFT  JOIN public.teams    ht        ON ht.id          = m.home_team_id
  LEFT  JOIN public.teams    at_team   ON at_team.id     = m.away_team_id
  LEFT  JOIN public.tees     pt        ON pt.id          = pm.player_tee_id
  LEFT  JOIN public.tees     ot        ON ot.id          = pm.opponent_tee_id
  WHERE m.season_id   = p_season_id
    AND m.week_number = p_week_number;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_matches_by_week(uuid, integer) TO authenticated;
