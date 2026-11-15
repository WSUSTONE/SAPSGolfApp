-- =============================================================================
-- !!! SUPERSEDED — DO NOT RE-RUN MANUALLY !!!
--
-- This migration's half-boundary uses `week_number <= split_week_number`
-- (puts the split week itself in the FIRST half). That definition was
-- replaced by `20260522_team_leaderboard_playoff_week.sql`, which:
--   * uses `week_number < split_week_number` (split week is the FIRST week
--     of the SECOND half), matching all UI banner text and admin helpers, and
--   * additionally excludes playoff weeks from standings.
--
-- The newer migration runs alphabetically after this one, so the final view
-- state is correct. Re-running this file by itself would silently flip the
-- half boundary by one week. Edit `20260522_team_leaderboard_playoff_week.sql`
-- instead.
-- =============================================================================
-- Enhanced team_leaderboard_view with split-week (half-season) support
-- 
-- When seasons.split_week_number is set:
--   - first_half_points:  points from weeks <= split_week_number
--   - second_half_points: points from weeks > split_week_number
--   - total_points:       combined (first + second half)
--
-- When split_week_number is NULL (no split):
--   - first_half_points = total_points
--   - second_half_points = 0
--   - total_points = combined
--
-- Individual player points always accumulate across full season (unchanged).
-- =============================================================================

-- Drop existing view first to allow column additions
DROP VIEW IF EXISTS public.team_leaderboard_view;

CREATE OR REPLACE VIEW public.team_leaderboard_view AS
WITH season_config AS (
  -- Get split_week_number per season
  SELECT 
    id AS season_id,
    split_week_number,
    split_week_number IS NOT NULL AS has_split
  FROM public.seasons
),
flat_points AS (
  -- Player's own points → attributed to their team
  SELECT
    m.season_id,
    m.id AS match_id,
    m.week_number,
    sc.has_split,
    sc.split_week_number,
    CASE
      WHEN m.week_number <= sc.split_week_number THEN 'first'
      ELSE 'second'
    END AS half,
    CASE
      WHEN EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.player_id AND team_id = m.home_team_id)
        THEN m.home_team_id
      WHEN EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.player_id AND team_id = m.away_team_id)
        THEN m.away_team_id
      WHEN EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.opponent_id AND team_id = m.away_team_id)
        THEN m.home_team_id
      WHEN EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.opponent_id AND team_id = m.home_team_id)
        THEN m.away_team_id
      ELSE NULL
    END AS team_id,
    pm.points
  FROM matches m
  JOIN player_matches pm ON pm.match_id = m.id
  JOIN season_config sc ON sc.season_id = m.season_id
  WHERE m.status = 'completed'
    AND pm.points IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.player_id AND team_id = m.home_team_id)
      OR EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.player_id AND team_id = m.away_team_id)
      OR EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.opponent_id AND team_id = m.home_team_id)
      OR EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.opponent_id AND team_id = m.away_team_id)
    )
  UNION ALL
  -- Player's opponent_points → attributed to the opposing team
  SELECT
    m.season_id,
    m.id AS match_id,
    m.week_number,
    sc.has_split,
    sc.split_week_number,
    CASE
      WHEN m.week_number <= sc.split_week_number THEN 'first'
      ELSE 'second'
    END AS half,
    CASE
      WHEN EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.player_id AND team_id = m.home_team_id)
        THEN m.away_team_id
      WHEN EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.player_id AND team_id = m.away_team_id)
        THEN m.home_team_id
      WHEN EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.opponent_id AND team_id = m.away_team_id)
        THEN m.away_team_id
      WHEN EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.opponent_id AND team_id = m.home_team_id)
        THEN m.home_team_id
      ELSE NULL
    END AS team_id,
    pm.opponent_points AS points
  FROM matches m
  JOIN player_matches pm ON pm.match_id = m.id
  JOIN season_config sc ON sc.season_id = m.season_id
  WHERE m.status = 'completed'
    AND pm.opponent_points IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.player_id AND team_id = m.home_team_id)
      OR EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.player_id AND team_id = m.away_team_id)
      OR EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.opponent_id AND team_id = m.home_team_id)
      OR EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.opponent_id AND team_id = m.away_team_id)
    )
),
match_team_ranked AS (
  SELECT
    season_id,
    match_id,
    team_id,
    half,
    has_split,
    points,
    row_number() OVER (
      PARTITION BY match_id, team_id
      ORDER BY points DESC
    ) AS rn
  FROM flat_points
  WHERE team_id IS NOT NULL
),
match_team_scores AS (
  SELECT 
    season_id, 
    match_id, 
    team_id, 
    half,
    sum(points) AS team_score
  FROM match_team_ranked
  WHERE rn <= 4
  GROUP BY season_id, match_id, team_id, half
),
match_results AS (
  SELECT
    home.season_id,
    home.match_id,
    home.half,
    home.team_id  AS home_team_id,
    away.team_id  AS away_team_id,
    home.team_score AS home_score,
    away.team_score AS away_score
  FROM match_team_scores home
  JOIN matches m ON m.id = home.match_id AND m.home_team_id = home.team_id
  JOIN match_team_scores away
    ON away.match_id = home.match_id
   AND away.team_id  = m.away_team_id
   AND away.half = home.half  -- Ensure same half
),
team_scores_raw AS (
  -- Home side
  SELECT 
    season_id, 
    home_team_id AS team_id, 
    half,
    home_score AS match_points,
    CASE WHEN home_score > away_score THEN 1 ELSE 0 END AS won
  FROM match_results
  UNION ALL
  -- Away side
  SELECT 
    season_id, 
    away_team_id AS team_id, 
    half,
    away_score AS match_points,
    CASE WHEN away_score > home_score THEN 1 ELSE 0 END AS won
  FROM match_results
),
team_scores AS (
  -- Aggregate per half
  SELECT
    season_id,
    team_id,
    half,
    sum(match_points) AS half_points,
    sum(won) AS half_wins,
    count(*) AS half_matches
  FROM team_scores_raw
  GROUP BY season_id, team_id, half
),
team_scores_pivot AS (
  -- Pivot first/second half into columns
  SELECT
    season_id,
    team_id,
    COALESCE(sum(CASE WHEN half = 'first' THEN half_points ELSE 0 END), 0) AS first_half_points,
    COALESCE(sum(CASE WHEN half = 'second' THEN half_points ELSE 0 END), 0) AS second_half_points,
    COALESCE(sum(CASE WHEN half = 'first' THEN half_wins ELSE 0 END), 0) AS first_half_wins,
    COALESCE(sum(CASE WHEN half = 'second' THEN half_wins ELSE 0 END), 0) AS second_half_wins,
    COALESCE(sum(CASE WHEN half = 'first' THEN half_matches ELSE 0 END), 0) AS first_half_matches,
    COALESCE(sum(CASE WHEN half = 'second' THEN half_matches ELSE 0 END), 0) AS second_half_matches,
    -- For seasons without split, 'first' half contains all matches
    sum(half_points) AS total_points,
    sum(half_wins) AS total_wins,
    sum(half_matches) AS total_matches
  FROM team_scores
  GROUP BY season_id, team_id
)
SELECT
  tsp.season_id,
  tsp.team_id,
  t.name AS team_name,
  -- First half stats
  tsp.first_half_points,
  tsp.first_half_wins,
  tsp.first_half_matches,
  -- Second half stats
  tsp.second_half_points,
  tsp.second_half_wins,
  tsp.second_half_matches,
  -- Combined stats
  tsp.total_points,
  tsp.total_wins AS matches_won,
  tsp.total_matches AS matches_played,
  -- Rankings (by total points, then by first half if tied)
  rank() OVER (
    PARTITION BY tsp.season_id 
    ORDER BY tsp.total_points DESC, tsp.first_half_points DESC
  ) AS rank,
  -- First half rank (for seasons with split)
  rank() OVER (
    PARTITION BY tsp.season_id 
    ORDER BY tsp.first_half_points DESC
  ) AS first_half_rank,
  -- Second half rank (for seasons with split)
  rank() OVER (
    PARTITION BY tsp.season_id 
    ORDER BY tsp.second_half_points DESC
  ) AS second_half_rank,
  -- Season has split indicator
  (SELECT has_split FROM season_config sc WHERE sc.season_id = tsp.season_id) AS has_split
FROM team_scores_pivot tsp
JOIN teams t ON t.id = tsp.team_id;

-- Grant access
GRANT SELECT ON public.team_leaderboard_view TO authenticated;
GRANT SELECT ON public.team_leaderboard_view TO anon;

COMMENT ON VIEW public.team_leaderboard_view IS 
'Team standings with split-season support. Shows first half, second half, and combined totals. 
When seasons.split_week_number is NULL, first_half_points = total_points and second_half_points = 0.';
