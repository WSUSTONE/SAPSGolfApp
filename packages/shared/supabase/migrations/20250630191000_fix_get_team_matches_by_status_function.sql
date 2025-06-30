-- Drop the old function to allow for signature changes and corrections.
DROP FUNCTION IF EXISTS get_team_matches_by_status(UUID, TEXT[]);

-- Recreate the function to fix incorrect column references.
-- 1. Changed `tp.position` to `pm.position`.
-- 2. Removed `season_id` from the `team_players` join condition.
-- 3. Changed `p.handicap` and `opp.handicap` to `p.index` and `opp.index` to match the schema.
CREATE OR REPLACE FUNCTION get_team_matches_by_status(p_team_id UUID, p_statuses TEXT[])
RETURNS TABLE (
    id UUID,
    match_id UUID,
    "date" TEXT,
    season_id UUID,
    course_id UUID,
    course_name TEXT,
    week_number INT,
    "status" TEXT,
    tee_time TEXT,
    tee_id UUID,
    player_id UUID,
    player_name TEXT,
    player_index NUMERIC,
    opponent_index NUMERIC,
    player_handicap INT,
    opponent_handicap INT,
    "position" INT,
    team_id UUID,
    opponent_team_id UUID,
    team_name TEXT,
    opponent_team_name TEXT,
    opponent_id UUID,
    opponent_name TEXT,
    nine_played TEXT,
    player_points NUMERIC,
    player_gross_score INT,
    player_net_score INT,
    opponent_points NUMERIC,
    opponent_gross_score INT,
    opponent_net_score INT,
    home_team_score NUMERIC,
    away_team_score NUMERIC,
    home_team_id UUID,
    away_team_id UUID,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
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
    AND m.status::text = ANY(p_statuses);
END;
$$;
