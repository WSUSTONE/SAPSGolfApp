-- Force refresh of player_matches_extended view to ensure it uses correct handicap data
-- This migration will drop and recreate the view to resolve any sync issues

-- Drop dependent functions first
DROP FUNCTION IF EXISTS get_player_matches_by_status(uuid,text[]) CASCADE;
DROP FUNCTION IF EXISTS get_team_matches_by_status(uuid,text[]) CASCADE;

-- Drop the view with CASCADE to handle any other dependencies
DROP VIEW IF EXISTS player_matches_extended CASCADE;

-- Recreate the view with explicit column selection to ensure correct handicap data
CREATE VIEW player_matches_extended AS
SELECT
    pm.id,
    pm.match_id,
    pm.player_id,
    pm.opponent_id,
    pm.updated_at,
    -- Explicitly select handicap values from player_matches table (NOT from players table)
    pm.player_handicap,
    pm.opponent_handicap,
    pm.tee_id,
    pm.position,
    pm.gross_score,
    pm.net_score,
    pm.points,
    pm.opponent_gross_score,
    pm.opponent_net_score,
    pm.opponent_points,
    pm.created_at,
    pm.tee_time,
    pm.nine_played,
    pm.status,
    -- Add JOINed data for the extended fields
    m.date,
    m.week_number,
    m.course_id,
    c.name AS course_name,
    p1.name AS player_name,
    p2.name AS opponent_name,
    t1.name AS team_name,
    t2.name AS opponent_team_name,
    -- Calculate team IDs from match data
    CASE 
        WHEN tp1.team_id IS NOT NULL THEN tp1.team_id
        ELSE NULL
    END AS team_id,
    CASE 
        WHEN tp2.team_id IS NOT NULL THEN tp2.team_id
        ELSE NULL
    END AS opponent_team_id,
    CASE 
        WHEN m.home_team_id = tp1.team_id THEN m.away_team_id
        ELSE m.home_team_id
    END AS opponent_actual_team_id,
    CASE 
        WHEN m.home_team_id = tp1.team_id THEN away_teams.name
        ELSE home_teams.name
    END AS opponent_actual_team_name
FROM
    player_matches pm
JOIN
    matches m ON pm.match_id = m.id
JOIN
    players p1 ON pm.player_id = p1.id
JOIN
    players p2 ON pm.opponent_id = p2.id
LEFT JOIN
    team_players tp1 ON pm.player_id = tp1.player_id
LEFT JOIN
    team_players tp2 ON pm.opponent_id = tp2.player_id
LEFT JOIN
    teams t1 ON tp1.team_id = t1.id
LEFT JOIN
    teams t2 ON tp2.team_id = t2.id
LEFT JOIN
    teams home_teams ON m.home_team_id = home_teams.id
LEFT JOIN
    teams away_teams ON m.away_team_id = away_teams.id
LEFT JOIN
    courses c ON m.course_id = c.id;

-- Recreate the get_player_matches_by_status function
CREATE OR REPLACE FUNCTION get_player_matches_by_status(p_player_id uuid, p_statuses text[] DEFAULT '{}'::text[])
RETURNS SETOF player_matches_extended AS $$
BEGIN
  IF array_length(p_statuses, 1) > 0 THEN
    RETURN QUERY
    SELECT *
    FROM player_matches_extended
    WHERE player_id = p_player_id
    AND status = ANY(p_statuses);
  ELSE
    RETURN QUERY
    SELECT *
    FROM player_matches_extended
    WHERE player_id = p_player_id;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Recreate the get_team_matches_by_status function
CREATE OR REPLACE FUNCTION get_team_matches_by_status(p_team_id uuid, p_statuses text[] DEFAULT '{}'::text[])
RETURNS SETOF player_matches_extended AS $$
BEGIN
  IF array_length(p_statuses, 1) > 0 THEN
    RETURN QUERY
    SELECT *
    FROM player_matches_extended pme
    WHERE pme.team_id = p_team_id
    AND pme.status = ANY(p_statuses);
  ELSE
    RETURN QUERY
    SELECT *
    FROM player_matches_extended pme
    WHERE pme.team_id = p_team_id;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Grant permissions
GRANT EXECUTE ON FUNCTION get_player_matches_by_status(uuid, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION get_team_matches_by_status(uuid, text[]) TO authenticated;
