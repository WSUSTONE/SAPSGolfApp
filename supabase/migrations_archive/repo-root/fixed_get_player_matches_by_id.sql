CREATE OR REPLACE FUNCTION public.get_player_matches_by_id(
    p_player_id uuid,
    p_season_id uuid DEFAULT NULL
)
RETURNS TABLE (
    course_id text,
    course_name text,
    created_at timestamptz,
    date text,
    gross_score numeric,
    id text,
    match_id text,
    net_score numeric,
    nine_played text,
    opponent_gross_score numeric,
    opponent_handicap numeric,
    opponent_id text,
    opponent_name text,
    opponent_net_score numeric,
    opponent_points numeric,
    opponent_team_id text,
    opponent_team_name text,
    opponent_tee_id text,
    player_handicap numeric,
    player_id text,
    player_name text,
    player_team_id text,
    player_team_name text,
    player_tee_id text,
    points numeric,
    "position" numeric,
    season_id text,
    season_name text,
    status text,
    tee_time text,
    updated_at timestamptz,
    week_number numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN QUERY
    WITH base_matches AS (
        SELECT DISTINCT ON (pm.id)
            pm.created_at,
            pm.gross_score::numeric,
            pm.id AS pm_id,
            pm.match_id,
            pm.net_score::numeric,
            pm.nine_played,
            pm.opponent_gross_score::numeric,
            pm.opponent_handicap::numeric,
            pm.opponent_id,
            opp.name AS opponent_name,
            pm.opponent_net_score::numeric,
            pm.opponent_points::numeric,
            opp_team.id AS opponent_team_id,
            opp_team.name AS opponent_team_name,
            pm.opponent_tee_id,
            pm.player_handicap::numeric,
            pm.player_id,
            player.name AS player_name,
            player_team.id AS player_team_id,
            player_team.name AS player_team_name,
            pm.player_tee_id,
            pm.points::numeric,
            pm."position"::numeric,
            m.status,
            pm.tee_time,
            pm.updated_at,
            m.date,
            m.week_number::numeric,
            m.course_id,
            c.name AS course_name,
            m.season_id,
            s.name AS season_name
        FROM player_matches pm
        LEFT JOIN players player ON player.id = pm.player_id
        LEFT JOIN players opp ON opp.id = pm.opponent_id
        LEFT JOIN matches m ON m.id = pm.match_id
        LEFT JOIN team_players tp_player ON tp_player.player_id = pm.player_id
        LEFT JOIN teams player_team ON player_team.id = tp_player.team_id 
                                   AND player_team.season_id = m.season_id
        LEFT JOIN team_players tp_opponent ON tp_opponent.player_id = pm.opponent_id
        LEFT JOIN teams opp_team ON opp_team.id = tp_opponent.team_id 
                                 AND opp_team.season_id = m.season_id
        LEFT JOIN courses c ON c.id = m.course_id
        LEFT JOIN seasons s ON s.id = m.season_id
        WHERE (pm.player_id = p_player_id OR pm.opponent_id = p_player_id)
          AND (p_season_id IS NULL AND m.season_id = (SELECT seasons.id FROM seasons WHERE seasons.is_active = true LIMIT 1)
               OR m.season_id = p_season_id)
        ORDER BY pm.id, m.date DESC, pm.created_at DESC
    )
    SELECT 
        base_matches.course_id::text,
        base_matches.course_name,
        base_matches.created_at,
        base_matches.date::text,
        base_matches.gross_score,
        base_matches.pm_id::text AS id,
        base_matches.match_id::text,
        base_matches.net_score,
        base_matches.nine_played::text,
        base_matches.opponent_gross_score,
        base_matches.opponent_handicap,
        base_matches.opponent_id::text,
        base_matches.opponent_name,
        base_matches.opponent_net_score,
        base_matches.opponent_points,
        base_matches.opponent_team_id::text,
        base_matches.opponent_team_name,
        base_matches.opponent_tee_id::text,
        base_matches.player_handicap,
        base_matches.player_id::text,
        base_matches.player_name,
        base_matches.player_team_id::text,
        base_matches.player_team_name,
        base_matches.player_tee_id::text,
        base_matches.points,
        base_matches."position",
        base_matches.season_id::text,
        base_matches.season_name,
        base_matches.status::text,
        base_matches.tee_time::text,
        base_matches.updated_at,
        base_matches.week_number
    FROM base_matches
    ORDER BY base_matches.date DESC, base_matches.created_at DESC;
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.get_player_matches_by_id TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_matches_by_id TO service_role;
