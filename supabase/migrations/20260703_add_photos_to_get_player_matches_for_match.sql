-- Add player_profile_photo_url and opponent_profile_photo_url to
-- get_player_matches_for_match RPC so the match detail table can render
-- player avatars (photo with initials fallback). The players are already
-- joined (p and o), so this only adds two projected columns.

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
  player_profile_photo_url      text,
  opponent_profile_photo_url    text,
  team_id                       uuid,
  opponent_team_id              uuid,
  course_id                     uuid,
  match_date                    date,
  week_number                   integer,
  season_id                     uuid,
  course_name                   text,
  home_team_id                  uuid,
  away_team_id                  uuid,
  player_absent                 boolean,
  opponent_absent               boolean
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
    pm.position AS pos,
    pm.player_handicap,
    pm.opponent_handicap,
    pm.player_tee_id,
    pm.opponent_tee_id,
    pt.name AS tee_name,
    ot.name AS opponent_tee_name,
    pm.gross_score,
    pm.net_score,
    pm.adjusted_gross_score,
    pm.points,
    pm.opponent_gross_score,
    pm.opponent_net_score,
    pm.opponent_adjusted_gross_score,
    pm.opponent_points,
    m.status AS match_status,
    pm.scorecard_image_url,
    pm.created_at,
    pm.updated_at,
    p.name AS player_name,
    o.name AS opponent_name,
    p.profile_photo_url AS player_profile_photo_url,
    o.profile_photo_url AS opponent_profile_photo_url,
    t.id AS team_id,
    ot_team.id AS opponent_team_id,
    m.course_id,
    m.date AS match_date,
    m.week_number,
    m.season_id,
    c.name AS course_name,
    m.home_team_id,
    m.away_team_id,
    pm.player_absent,
    pm.opponent_absent
  FROM player_matches pm
  LEFT JOIN players p ON p.id = pm.player_id
  LEFT JOIN players o ON o.id = pm.opponent_id
  LEFT JOIN matches m ON m.id = pm.match_id
  LEFT JOIN courses c ON c.id = m.course_id
  LEFT JOIN teams t ON t.id = m.home_team_id
  LEFT JOIN teams ot_team ON ot_team.id = m.away_team_id
  LEFT JOIN tees pt ON pt.id = pm.player_tee_id
  LEFT JOIN tees ot ON ot.id = pm.opponent_tee_id
  WHERE pm.match_id = p_match_id
  ORDER BY pm.position;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_matches_for_match(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_matches_for_match(uuid) TO anon;
