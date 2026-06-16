-- Migration: Add absence counts to get_player_leaderboard RPC
-- This updates the function to return times_absent, first_half_absences, and second_half_absences

-- First, drop the existing function if it exists (to allow recreation with new return type)
DROP FUNCTION IF EXISTS get_player_leaderboard(uuid);

-- Create updated function with absence tracking
CREATE OR REPLACE FUNCTION get_player_leaderboard(season_id_param uuid)
RETURNS TABLE (
    player_id uuid,
    player_name text,
    team_id uuid,
    team_name text,
    team_position integer,
    matches_played integer,
    matches_won integer,
    total_points numeric,
    average_points numeric,
    average_gross_score numeric,
    average_net_score numeric,
    low_gross_score integer,
    low_net_score integer,
    overall_rank integer,
    times_absent integer,
    first_half_absences integer,
    second_half_absences integer
) AS $$
DECLARE
    split_week integer;
BEGIN
    -- Get the split week for this season (0 if no split)
    SELECT COALESCE(s.split_week_number, 0) INTO split_week
    FROM seasons s
    WHERE s.id = season_id_param;

    RETURN QUERY
    WITH player_stats AS (
        SELECT
            p.id AS pid,
            p.name AS pname,
            p.handicap_index AS pindex,
            tp.team_id AS tid,
            t.name AS tname,
            tp.position AS tpos,
            -- Points: use player-side points when player is player_id,
            -- opponent-side points when player is opponent_id.
            COALESCE(SUM(CASE
                WHEN pm.player_id = p.id THEN pm.points
                WHEN pm.opponent_id = p.id THEN pm.opponent_points
                ELSE 0 END), 0) AS total_pts,
            -- Matches played: every row the player participated in (either side)
            COUNT(pm.id) AS matches_pl,
            -- Wins: player-side win OR opponent-side win
            COUNT(pm.id) FILTER (WHERE
                (pm.player_id = p.id AND pm.points > COALESCE(pm.opponent_points, 0)) OR
                (pm.opponent_id = p.id AND pm.opponent_points > COALESCE(pm.points, 0))
            ) AS matches_w,
            -- Total absences (either side)
            COUNT(pm.id) FILTER (WHERE
                (pm.player_id = p.id AND pm.player_absent = true) OR
                (pm.opponent_id = p.id AND pm.opponent_absent = true)
            ) AS abs_total,
            -- First half absences (either side)
            COUNT(pm.id) FILTER (WHERE split_week > 0 AND m.week_number < split_week AND (
                (pm.player_id = p.id AND pm.player_absent = true) OR
                (pm.opponent_id = p.id AND pm.opponent_absent = true)
            )) AS abs_first,
            -- Second half absences (either side)
            COUNT(pm.id) FILTER (WHERE split_week > 0 AND m.week_number >= split_week AND (
                (pm.player_id = p.id AND pm.player_absent = true) OR
                (pm.opponent_id = p.id AND pm.opponent_absent = true)
            )) AS abs_second,
            -- Score aggregates (player-side or opponent-side, non-absent rounds only)
            ARRAY_AGG(CASE
                WHEN pm.player_id = p.id AND pm.player_absent = false THEN pm.gross_score
                WHEN pm.opponent_id = p.id AND pm.opponent_absent = false THEN pm.opponent_gross_score
                ELSE NULL END) FILTER (WHERE
                    (pm.player_id = p.id AND pm.player_absent = false AND pm.gross_score IS NOT NULL) OR
                    (pm.opponent_id = p.id AND pm.opponent_absent = false AND pm.opponent_gross_score IS NOT NULL)
                ) AS gross_scores,
            ARRAY_AGG(CASE
                WHEN pm.player_id = p.id AND pm.player_absent = false THEN pm.net_score
                WHEN pm.opponent_id = p.id AND pm.opponent_absent = false THEN pm.opponent_net_score
                ELSE NULL END) FILTER (WHERE
                    (pm.player_id = p.id AND pm.player_absent = false AND pm.net_score IS NOT NULL) OR
                    (pm.opponent_id = p.id AND pm.opponent_absent = false AND pm.opponent_net_score IS NOT NULL)
                ) AS net_scores
        FROM players p
        -- INNER JOIN scopes the player's team membership to THIS season only,
        -- preventing duplicate rows for players who played in multiple seasons.
        JOIN team_players tp ON tp.player_id = p.id
        JOIN teams t ON t.id = tp.team_id AND t.season_id = season_id_param
        LEFT JOIN player_matches pm ON (
            (pm.player_id = p.id OR pm.opponent_id = p.id)
            AND pm.match_id IN (SELECT m2.id FROM matches m2 WHERE m2.season_id = season_id_param AND m2.status = 'completed')
        )
        LEFT JOIN matches m ON m.id = pm.match_id
        GROUP BY p.id, p.name, p.handicap_index, tp.team_id, t.name, tp.position
    )
    SELECT
        ps.pid AS player_id,
        ps.pname AS player_name,
        ps.tid AS team_id,
        ps.tname AS team_name,
        ps.tpos AS team_position,
        ps.matches_pl::integer AS matches_played,
        ps.matches_w::integer AS matches_won,
        ps.total_pts AS total_points,
        CASE WHEN ps.matches_pl > 0 THEN ROUND(ps.total_pts / ps.matches_pl, 2) ELSE 0 END AS average_points,
        CASE WHEN array_length(ps.gross_scores, 1) > 0 
            THEN ROUND((SELECT AVG(v) FROM UNNEST(ps.gross_scores) v), 2) 
            ELSE NULL END AS average_gross_score,
        CASE WHEN array_length(ps.net_scores, 1) > 0 
            THEN ROUND((SELECT AVG(v) FROM UNNEST(ps.net_scores) v), 2) 
            ELSE NULL END AS average_net_score,
        (SELECT MIN(v) FROM UNNEST(ps.gross_scores) v) AS low_gross_score,
        (SELECT MIN(v) FROM UNNEST(ps.net_scores) v) AS low_net_score,
        ROW_NUMBER() OVER (ORDER BY ps.total_pts DESC, ps.matches_pl DESC)::integer AS overall_rank,
        ps.abs_total::integer AS times_absent,
        ps.abs_first::integer AS first_half_absences,
        ps.abs_second::integer AS second_half_absences
    FROM player_stats ps
    ORDER BY ps.total_pts DESC, ps.matches_pl DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute to authenticated users
GRANT EXECUTE ON FUNCTION get_player_leaderboard(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION get_player_leaderboard(uuid) TO anon;
