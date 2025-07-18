-- Fix player_matches_extended view to use calculated course handicaps instead of player index
-- The view was incorrectly showing player.index instead of the calculated course handicap from player_matches

-- First, drop dependent functions
DROP FUNCTION IF EXISTS get_player_matches_by_status(uuid,text[]);
DROP FUNCTION IF EXISTS get_team_matches_by_status(uuid,text);

-- Now we can safely drop the view
DROP VIEW IF EXISTS public.player_matches_extended;

CREATE VIEW public.player_matches_extended AS
SELECT
    pm.id,
    pm.match_id,
    pm.player_id,
    pm.opponent_id,
    pm.tee_time,
    pm.tee_id,
    pm.position,
    pm.nine_played,
    pm.gross_score,
    pm.net_score,
    pm.points,
    pm.opponent_gross_score,
    pm.opponent_net_score,
    pm.opponent_points,
    pm.created_at,
    pm.updated_at,
    m.date,
    m.week_number,
    m.status,
    m.course_id,
    c.name AS course_name,
    p.name AS player_name,
    -- Use calculated course handicap from player_matches instead of player index
    pm.player_handicap,
    o.name AS opponent_name,
    -- Use calculated course handicap from player_matches instead of opponent index
    pm.opponent_handicap,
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
JOIN courses c ON m.course_id = c.id
JOIN players p ON pm.player_id = p.id
LEFT JOIN players o ON pm.opponent_id = o.id
LEFT JOIN LATERAL (
    SELECT tp.team_id, t.name AS team_name
    FROM team_players tp
    JOIN teams t ON tp.team_id = t.id
    WHERE tp.player_id = pm.player_id
    LIMIT 1
) pt ON true
LEFT JOIN LATERAL (
    SELECT tp.team_id, t.name AS team_name
    FROM team_players tp
    JOIN teams t ON tp.team_id = t.id
    WHERE tp.player_id = pm.opponent_id
    LIMIT 1
) ot ON true
LEFT JOIN teams home_teams ON m.home_team_id = home_teams.id
LEFT JOIN teams away_teams ON m.away_team_id = away_teams.id;

-- Recreate the dependent functions
CREATE OR REPLACE FUNCTION get_player_matches_by_status(p_player_id UUID, p_statuses TEXT[])
RETURNS SETOF public.player_matches_extended
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT *
    FROM public.player_matches_extended
    WHERE player_matches_extended.player_id = p_player_id
      AND player_matches_extended.status = ANY(p_statuses);
END;
$$;

CREATE OR REPLACE FUNCTION get_team_matches_by_status(p_team_id UUID, p_status TEXT)
RETURNS SETOF public.player_matches_extended
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT *
  FROM public.player_matches_extended pme
  WHERE pme.status = p_status
    AND pme.team_id = p_team_id;
END;
$$;
