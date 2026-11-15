-- Add tee_name + opponent_tee_name to get_player_matches_for_match
--
-- Minimal-diff update: identical body to the existing function plus two
-- LEFT JOINs to public.tees and two new return columns. Everything else —
-- the join structure for player/opponent teams, ordering, casts — is
-- preserved exactly as it was.

DROP FUNCTION IF EXISTS public.get_player_matches_for_match(uuid);

CREATE OR REPLACE FUNCTION public.get_player_matches_for_match(
  p_match_id uuid
)
RETURNS TABLE (
  id                            uuid,
  match_id                      uuid,
  player_id                     uuid,
  opponent_id                   uuid,
  nine_played                   text,
  tee_time                      text,
  pos                           integer,
  player_handicap               numeric,
  opponent_handicap             numeric,
  player_tee_id                 uuid,
  opponent_tee_id               uuid,
  tee_name                      text,
  opponent_tee_name             text,
  gross_score                   integer,
  net_score                     integer,
  adjusted_gross_score          integer,
  points                        numeric,
  opponent_gross_score          integer,
  opponent_net_score            integer,
  opponent_adjusted_gross_score integer,
  opponent_points               numeric,
  match_status                  text,
  scorecard_image_url           text,
  created_at                    timestamptz,
  updated_at                    timestamptz,
  player_name                   text,
  opponent_name                 text,
  team_id                       uuid,
  opponent_team_id              uuid,
  course_id                     uuid,
  match_date                    date,
  week_number                   integer,
  season_id                     uuid,
  course_name                   text,
  home_team_id                  uuid,
  away_team_id                  uuid
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    pm.id,
    pm.match_id,
    pm.player_id,
    pm.opponent_id,
    pm.nine_played,
    pm.tee_time,
    pm.position                     AS pos,
    pm.player_handicap,
    pm.opponent_handicap,
    pm.player_tee_id,
    pm.opponent_tee_id,
    t_player.name::text             AS tee_name,
    t_opp.name::text                AS opponent_tee_name,
    pm.gross_score,
    pm.net_score,
    pm.adjusted_gross_score,
    pm.points,
    pm.opponent_gross_score,
    pm.opponent_net_score,
    pm.opponent_adjusted_gross_score,
    pm.opponent_points,
    pm.status                       AS match_status,
    pm.scorecard_image_url,
    pm.created_at,
    pm.updated_at,
    p.name::text                    AS player_name,
    opp.name::text                  AS opponent_name,
    tp.team_id                      AS team_id,
    otp.team_id                     AS opponent_team_id,
    m.course_id,
    m.date                          AS match_date,
    m.week_number,
    m.season_id,
    c.name::text                    AS course_name,
    m.home_team_id,
    m.away_team_id
  FROM public.player_matches pm
  JOIN public.matches m        ON m.id = pm.match_id
  LEFT JOIN public.players p   ON p.id = pm.player_id
  LEFT JOIN public.players opp ON opp.id = pm.opponent_id
  LEFT JOIN public.courses c   ON c.id = m.course_id
  LEFT JOIN public.team_players tp
    ON tp.player_id = pm.player_id
   AND tp.team_id IN (m.home_team_id, m.away_team_id)
  LEFT JOIN public.team_players otp
    ON otp.player_id = pm.opponent_id
   AND otp.team_id IN (m.home_team_id, m.away_team_id)
  LEFT JOIN public.tees t_player ON t_player.id = pm.player_tee_id
  LEFT JOIN public.tees t_opp    ON t_opp.id    = pm.opponent_tee_id
  WHERE pm.match_id = p_match_id
  ORDER BY pm.position;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_matches_for_match(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_matches_for_match(uuid) TO anon;
