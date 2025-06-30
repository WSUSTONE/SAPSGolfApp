-- Functions to safely query match data with RLS enabled

-- 1. Get player matches by status
CREATE OR REPLACE FUNCTION get_player_matches_by_status(p_player_id UUID, p_statuses TEXT[])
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
        p.handicap as player_index,
        opp.handicap as opponent_index,
        pm.player_handicap,
        pm.opponent_handicap,
        tp.position,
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
    LEFT JOIN team_players tp ON p.id = tp.player_id AND m.season_id = tp.season_id
    LEFT JOIN teams t ON tp.team_id = t.id
    LEFT JOIN team_players otp ON opp.id = otp.player_id AND m.season_id = otp.season_id
    LEFT JOIN teams ot ON otp.team_id = ot.id
    WHERE pm.player_id = p_player_id
    AND m.status::text = ANY(p_statuses);
END;
$$;

-- 2. Get full match details
CREATE OR REPLACE FUNCTION get_match_details(p_match_id UUID)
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
        pm.nine_played
    FROM matches m
    JOIN courses c ON m.course_id = c.id
    JOIN seasons s ON m.season_id = s.id
    JOIN teams ht ON m.home_team_id = ht.id
    JOIN teams awt ON m.away_team_id = awt.id
    JOIN player_matches pm ON m.id = pm.match_id
    JOIN players p ON pm.player_id = p.id
    JOIN players opp ON pm.opponent_id = opp.id
    WHERE m.id = p_match_id;
END;
$$;

-- 3. Get course holes
CREATE OR REPLACE FUNCTION get_course_holes(p_course_id UUID, p_tee_id UUID)
RETURNS TABLE(
    id uuid,
    course text,
    hole_number integer,
    par integer,
    yardage integer,
    stroke_index integer,
    created_at timestamp with time zone,
    updated_at timestamp with time zone,
    course_id uuid,
    tee_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT
        ch.id,
        ch.course,
        ch.hole_number,
        ch.par,
        ch.yardage,
        ch.stroke_index,
        ch.created_at,
        ch.updated_at,
        ch.course_id,
        ch.tee_id
    FROM public.course_holes ch
    WHERE ch.course_id = p_course_id AND ch.tee_id = p_tee_id
    ORDER BY ch.hole_number;
END;
$$;

