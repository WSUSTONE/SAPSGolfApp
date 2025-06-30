-- Drop the old function to allow for the join changes
DROP FUNCTION IF EXISTS get_match_details(UUID);

-- Recreate the function using LEFT JOINs for all related tables to ensure it is resilient to missing data
CREATE FUNCTION get_match_details(p_match_id UUID)
RETURNS TABLE (
    id UUID,
    "date" TEXT,
    "status" TEXT,
    course_name TEXT,
    season_name TEXT,
    home_team_name TEXT,
    away_team_name TEXT,
    home_team_score NUMERIC,
    away_team_score NUMERIC,
    home_team_id UUID,
    away_team_id UUID,
    season_id UUID,
    course_id UUID,
    player_match_id UUID,
    player_id UUID,
    player_name TEXT,
    opponent_id UUID,
    opponent_name TEXT,
    tee_time TEXT,
    nine_played TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT
        m.id,
        m.date::text,
        m.status::text,
        c.name as course_name,
        s.name as season_name,
        ht.name as home_team_name,
        awt.name as away_team_name,
        m.home_team_score,
        m.away_team_score,
        m.home_team_id,
        m.away_team_id,
        m.season_id,
        m.course_id,
        pm.id as player_match_id,
        p.id as player_id,
        p.name as player_name,
        opp.id as opponent_id,
        opp.name as opponent_name,
        pm.tee_time::text,
        pm.nine_played::text
    FROM matches m
    LEFT JOIN courses c ON m.course_id = c.id
    LEFT JOIN seasons s ON m.season_id = s.id
    LEFT JOIN teams ht ON m.home_team_id = ht.id
    LEFT JOIN teams awt ON m.away_team_id = awt.id
    LEFT JOIN player_matches pm ON m.id = pm.match_id
    LEFT JOIN players p ON pm.player_id = p.id
    LEFT JOIN players opp ON pm.opponent_id = opp.id
    WHERE m.id = p_match_id;
END;
$$;
