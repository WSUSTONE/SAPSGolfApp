-- Drop the existing view and dependent objects
DROP VIEW IF EXISTS player_matches_extended CASCADE;

-- Recreate the view using player_matches.status instead of matches.status
CREATE VIEW player_matches_extended AS
SELECT pm.id,
  pm.match_id,
  pm.player_id,
  pm.opponent_id,
  pm.tee_time,
  pm.tee_id,
  pm."position",
  pm.nine_played,
  pm.gross_score,
  pm.net_score,
  pm.points,
  pm.opponent_gross_score,
  pm.opponent_net_score,
  pm.opponent_points,
  pm.created_at,
  pm.updated_at,
  pm.status, -- Changed from m.status to pm.status
  m.date,
  m.week_number,
  m.course_id,
  c.name AS course_name,
  p.name AS player_name,
  p.index AS player_handicap,
  o.name AS opponent_name,
  o.index AS opponent_handicap,
  pt.team_id,
  pt.team_name,
  ot.team_id AS opponent_team_id,
  ot.team_name AS opponent_team_name,
  CASE
      WHEN m.home_team_id = pt.team_id THEN m.away_team_id
      ELSE m.home_team_id
  END AS opponent_actual_team_id,
  CASE
      WHEN m.home_team_id = pt.team_id THEN away_teams.name
      ELSE home_teams.name
  END AS opponent_actual_team_name
FROM player_matches pm
  JOIN matches m ON pm.match_id = m.id
  JOIN players p ON pm.player_id = p.id
  LEFT JOIN players o ON pm.opponent_id = o.id
  JOIN courses c ON m.course_id = c.id
  LEFT JOIN teams home_teams ON m.home_team_id = home_teams.id
  LEFT JOIN teams away_teams ON m.away_team_id = away_teams.id
  LEFT JOIN LATERAL ( SELECT tp.team_id,
      t.name AS team_name
      FROM team_players tp
      JOIN teams t ON tp.team_id = t.id
      WHERE tp.player_id = p.id AND (tp.team_id = m.home_team_id OR tp.team_id = m.away_team_id)
      LIMIT 1) pt ON true
  LEFT JOIN LATERAL ( SELECT tp.team_id,
      t.name AS team_name
      FROM team_players tp
      JOIN teams t ON tp.team_id = t.id
      WHERE tp.player_id = o.id AND (tp.team_id = m.home_team_id OR tp.team_id = m.away_team_id)
      LIMIT 1) ot ON true;

-- Recreate dependent functions
-- Recreate get_player_matches_by_status function
CREATE OR REPLACE FUNCTION get_player_matches_by_status(p_player_id uuid, p_statuses text[] DEFAULT NULL)
RETURNS SETOF player_matches_extended
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_statuses IS NULL THEN
    RETURN QUERY
    SELECT * FROM player_matches_extended
    WHERE player_id = p_player_id
    ORDER BY date DESC;
  ELSE
    RETURN QUERY
    SELECT * FROM player_matches_extended
    WHERE player_id = p_player_id
    AND status = ANY(p_statuses)
    ORDER BY date DESC;
  END IF;
END;
$$;

-- Recreate get_team_matches_by_status function
CREATE OR REPLACE FUNCTION get_team_matches_by_status(p_team_id uuid, p_statuses text[])
RETURNS SETOF player_matches_extended
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    SELECT
        pm.id,
        m.id as match_id,
        m.date::text,
        m.season_id,
        c.id as course_id,
        c.name as course_name,
        m.week_number,
        m.status::text,
        pm.tee_time::text,
        pm.tee_id,
        p.id as player_id,
        p.name as player_name,
        p.index as player_index, -- Corrected from p.handicap
        opp.index as opponent_index, -- Corrected from opp.handicap
        pm.player_handicap,
        pm.opponent_handicap,
        pm.position, -- Corrected from tp.position
        t.id as team_id,
        ot.id as opponent_team_id,
        t.name as team_name,
        ot.name as opponent_team_name,
        opp.id as opponent_id,
        opp.name as opponent_name,
        pm.nine_played,
        pm.points as player_points,
        pm.gross_score as player_gross_score,
        pm.net_score as player_net_score,
        pm.opponent_points,
        pm.opponent_gross_score,
        pm.opponent_net_score,
        m.home_team_score,
        m.away_team_score,
        m.home_team_id,
        m.away_team_id,
        pm.created_at,
        pm.updated_at
    FROM player_matches pm
    JOIN matches m ON pm.match_id = m.id
    JOIN players p ON pm.player_id = p.id
    JOIN players opp ON pm.opponent_id = opp.id
    JOIN courses c ON m.course_id = c.id
    JOIN team_players tp ON p.id = tp.player_id -- Corrected join
    JOIN teams t ON tp.team_id = t.id
    LEFT JOIN team_players otp ON opp.id = otp.player_id -- Corrected join
    LEFT JOIN teams ot ON otp.team_id = ot.id
    WHERE t.id = p_team_id
    AND pm.status::text = ANY(p_statuses);
END;
$$;
