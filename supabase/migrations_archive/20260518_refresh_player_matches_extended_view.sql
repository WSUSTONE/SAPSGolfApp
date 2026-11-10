-- =============================================================================
-- Refresh player_matches_extended view
--
-- Adds columns that were added to player_matches after the view was originally
-- created and never back-filled into the view definition:
--   player_absent, opponent_absent
--   player_confirmed, opponent_confirmed
--   player_confirmed_by, opponent_confirmed_by
--   player_confirmed_at, opponent_confirmed_at
-- =============================================================================

DROP VIEW IF EXISTS public.player_matches_extended;

CREATE VIEW public.player_matches_extended AS
SELECT
  pm.id,
  pm.match_id,
  pm.player_id,
  pm.opponent_id,
  pm.position,
  pm.nine_played,
  pm.tee_time,
  pm.status,

  -- Scores & points
  pm.gross_score,
  pm.net_score,
  pm.points,
  pm.opponent_gross_score,
  pm.opponent_net_score,
  pm.opponent_points,

  -- Handicaps (locked at match time)
  pm.player_handicap,
  pm.opponent_handicap,

  -- Tees
  pm.player_tee_id,
  pt.name                        AS player_tee_name,
  pm.opponent_tee_id,
  ot.name                        AS opponent_tee_name,
  pm.player_tee_id               AS tee_id,       -- legacy alias
  pt.name                        AS tee_name,     -- legacy alias

  -- Absence flags
  pm.player_absent,
  pm.opponent_absent,

  -- Confirmation flags
  pm.player_confirmed,
  pm.opponent_confirmed,
  pm.player_confirmed_by,
  pm.opponent_confirmed_by,
  pm.player_confirmed_at,
  pm.opponent_confirmed_at,

  -- Player info
  p_player.name                  AS player_name,
  p_player.index                 AS player_handicap_index,

  -- Opponent info
  p_opp.name                     AS opponent_name,
  p_opp.index                    AS opponent_handicap_index,

  -- Player team
  ht.id                          AS player_team_id,
  ht.name                        AS player_team_name,
  ht.id                          AS team_id,      -- legacy alias
  ht.name                        AS team_name,    -- legacy alias

  -- Opponent team
  at_team.id                     AS opponent_team_id,
  at_team.name                   AS opponent_team_name,
  at_team.id                     AS opponent_actual_team_id,   -- legacy alias
  at_team.name                   AS opponent_actual_team_name, -- legacy alias

  -- Match / season context
  m.status                       AS match_status,
  m.date,
  m.week_number,
  m.season_id,
  m.course_id,
  c.name                         AS course_name,

  pm.created_at,
  pm.updated_at

FROM  public.player_matches pm
JOIN  public.matches   m         ON m.id          = pm.match_id
JOIN  public.players   p_player  ON p_player.id   = pm.player_id
LEFT  JOIN public.players   p_opp     ON p_opp.id      = pm.opponent_id
JOIN  public.courses   c         ON c.id          = m.course_id
LEFT  JOIN public.teams    ht        ON ht.id          = m.home_team_id
LEFT  JOIN public.teams    at_team   ON at_team.id     = m.away_team_id
LEFT  JOIN public.tees     pt        ON pt.id          = pm.player_tee_id
LEFT  JOIN public.tees     ot        ON ot.id          = pm.opponent_tee_id;

GRANT SELECT ON public.player_matches_extended TO authenticated;
GRANT SELECT ON public.player_matches_extended TO service_role;
