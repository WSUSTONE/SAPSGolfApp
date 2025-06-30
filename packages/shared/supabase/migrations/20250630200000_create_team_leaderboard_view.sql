-- This view calculates team statistics and rankings, which is required by the get_player_leaderboard_stats function.
-- It resolves the 'relation "team_leaderboard_view" does not exist' error.
DROP VIEW IF EXISTS public.team_leaderboard_view;

CREATE OR REPLACE VIEW public.team_leaderboard_view AS
WITH team_match_stats AS (
    -- First, calculate statistics for each team based on completed matches
    SELECT
        t.id AS team_id,
        t.season_id,
        COUNT(m.id) AS matches_played,
        SUM(
            CASE
                WHEN m.home_team_id = t.id AND m.home_team_score > m.away_team_score THEN 1
                WHEN m.away_team_id = t.id AND m.away_team_score > m.home_team_score THEN 1
                ELSE 0
            END
        )::BIGINT AS matches_won,
        SUM(
            CASE
                WHEN m.home_team_id = t.id THEN m.home_team_score
                ELSE m.away_team_score
            END
        ) AS total_points
    FROM public.teams t
    LEFT JOIN public.matches m ON (t.id = m.home_team_id OR t.id = m.away_team_id) AND m.status = 'completed'
    GROUP BY t.id, t.season_id
),
team_player_counts AS (
    -- Then, count the number of players on each team
    SELECT
        tp.team_id,
        COUNT(tp.player_id)::BIGINT as player_count
    FROM public.team_players tp
    GROUP BY tp.team_id
)
-- Finally, combine all the stats and calculate the rank
SELECT
    t.id AS team_id,
    t.name AS team_name,
    COALESCE(tms.season_id, t.season_id) as season_id,
    COALESCE(tms.matches_played, 0)::BIGINT AS matches_played,
    COALESCE(tms.matches_won, 0)::BIGINT AS matches_won,
    COALESCE(tms.total_points, 0) AS total_points,
    COALESCE(tpc.player_count, 0)::BIGINT AS player_count,
    CASE
        WHEN COALESCE(tms.matches_played, 0) > 0 THEN (COALESCE(tms.matches_won, 0)::NUMERIC / tms.matches_played) * 100
        ELSE 0
    END AS win_percentage,
    RANK() OVER (PARTITION BY COALESCE(tms.season_id, t.season_id) ORDER BY COALESCE(tms.total_points, 0) DESC) AS rank
FROM public.teams t
LEFT JOIN team_match_stats tms ON t.id = tms.team_id
LEFT JOIN team_player_counts tpc ON t.id = tpc.team_id;
