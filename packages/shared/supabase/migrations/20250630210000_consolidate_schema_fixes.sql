-- This is a consolidated migration to fix multiple related issues with database views and functions.
-- It addresses errors related to missing columns and incorrect joins, ensuring the database schema
-- is consistent with the application's data access patterns.
-- This version explicitly drops objects before recreating them to avoid conflicts, and correctly handles the leaderboard_view as a MATERIALIZED VIEW.

-- Step 1: Drop dependent functions and existing views/materialized views to prevent conflicts.
DROP FUNCTION IF EXISTS get_player_leaderboard_stats(UUID);
DROP FUNCTION IF EXISTS get_team_matches_by_status(uuid, text);
DROP MATERIALIZED VIEW IF EXISTS public.leaderboard_view; -- Corrected to drop MATERIALIZED VIEW
DROP VIEW IF EXISTS public.team_leaderboard_view;

-- Step 2: Create the team_leaderboard_view
-- This view is required to get team rankings.
CREATE VIEW public.team_leaderboard_view AS
WITH team_scores AS (
    SELECT
        m.season_id,
        t.id AS team_id,
        t.name AS team_name,
        SUM(
            CASE
                WHEN m.home_team_id = t.id THEN m.home_team_score
                WHEN m.away_team_id = t.id THEN m.away_team_score
                ELSE 0
            END
        ) AS total_points,
        SUM(
            CASE
                WHEN m.home_team_id = t.id AND m.home_team_score > m.away_team_score THEN 1
                WHEN m.away_team_id = t.id AND m.away_team_score > m.home_team_score THEN 1
                ELSE 0
            END
        ) AS matches_won,
        COUNT(m.id) AS matches_played
    FROM public.teams t
    JOIN public.matches m ON (t.id = m.home_team_id OR t.id = m.away_team_id)
    WHERE m.status = 'completed'
    GROUP BY m.season_id, t.id, t.name
)
SELECT
    ts.season_id,
    ts.team_id,
    ts.team_name,
    ts.total_points,
    ts.matches_won,
    ts.matches_played,
    RANK() OVER (PARTITION BY ts.season_id ORDER BY ts.total_points DESC) AS rank
FROM team_scores ts;

-- Step 3: Create the corrected leaderboard_view as a MATERIALIZED VIEW
-- This version includes the 'position_in_team' column.
CREATE MATERIALIZED VIEW public.leaderboard_view AS
SELECT
    p.id AS player_id,
    p.name AS player_name,
    p.index AS player_handicap,
    tp.team_id,
    t.name AS team_name,
    tp.position AS position_in_team,
    COALESCE(pss.total_points, 0) AS total_points,
    COALESCE(pss.matches_played, 0) AS matches_played,
    pss.season_id,
    RANK() OVER (PARTITION BY pss.season_id ORDER BY COALESCE(pss.total_points, 0) DESC) AS rank
FROM public.players p
LEFT JOIN public.team_players tp ON p.id = tp.player_id
LEFT JOIN public.teams t ON tp.team_id = t.id
LEFT JOIN public.player_season_statistics pss ON p.id = pss.player_id AND t.season_id = pss.season_id
WHERE p.is_active = true;

-- Step 4: Recreate the get_player_leaderboard_stats function
-- This function now uses the corrected views.
CREATE OR REPLACE FUNCTION get_player_leaderboard_stats(p_player_id UUID)
RETURNS TABLE(
    player_id UUID,
    rank BIGINT,
    points NUMERIC,
    total_players BIGINT,
    team_rank BIGINT,
    position_in_team INT,
    handicap NUMERIC,
    team_id UUID,
    team_name TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT
    lv.player_id,
    lv.rank,
    lv.total_points AS points,
    (SELECT count(*) FROM leaderboard_view lv_count WHERE lv_count.season_id = lv.season_id) AS total_players,
    tlv.rank AS team_rank,
    lv.position_in_team,
    lv.player_handicap AS handicap,
    lv.team_id,
    lv.team_name
  FROM public.leaderboard_view lv
  LEFT JOIN public.team_leaderboard_view tlv ON lv.team_id = tlv.team_id AND lv.season_id = tlv.season_id
  WHERE lv.player_id = p_player_id;
END;
$$;

-- Step 5: Recreate the get_team_matches_by_status function
-- This function now uses the 'player_matches_extended' view for simplicity and correctness.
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
