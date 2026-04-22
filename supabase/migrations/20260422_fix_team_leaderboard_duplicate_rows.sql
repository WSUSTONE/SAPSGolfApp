-- =============================================================================
-- Fix team_leaderboard_view producing duplicate rows per team.
--
-- Root cause: the team_scores CTE used UNION ALL to accumulate home and away
-- totals separately, then selected directly from it without a final GROUP BY.
-- A team that appeared as both home and away across different weeks would
-- produce two rows in the view instead of one merged row.
--
-- Fix: add a final aggregation step that collapses home+away rows per team
-- before the outer SELECT and rank() window function.
-- =============================================================================

CREATE OR REPLACE VIEW public.team_leaderboard_view AS
WITH flat_points AS (
  -- Player's own points → attributed to their team
  SELECT
    m.season_id,
    m.id AS match_id,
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
    points,
    row_number() OVER (
      PARTITION BY match_id, team_id
      ORDER BY points DESC
    ) AS rn
  FROM flat_points
  WHERE team_id IS NOT NULL
),
match_team_scores AS (
  SELECT season_id, match_id, team_id, sum(points) AS team_score
  FROM match_team_ranked
  WHERE rn <= 4
  GROUP BY season_id, match_id, team_id
),
match_results AS (
  SELECT
    home.season_id,
    home.match_id,
    home.team_id  AS home_team_id,
    away.team_id  AS away_team_id,
    home.team_score AS home_score,
    away.team_score AS away_score
  FROM match_team_scores home
  JOIN matches m ON m.id = home.match_id AND m.home_team_id = home.team_id
  JOIN match_team_scores away
    ON away.match_id = home.match_id
   AND away.team_id  = m.away_team_id
),
team_scores_raw AS (
  -- Home side
  SELECT season_id, home_team_id AS team_id, home_score AS match_points,
    CASE WHEN home_score > away_score THEN 1 ELSE 0 END AS won
  FROM match_results
  UNION ALL
  -- Away side
  SELECT season_id, away_team_id AS team_id, away_score AS match_points,
    CASE WHEN away_score > home_score THEN 1 ELSE 0 END AS won
  FROM match_results
),
team_scores AS (
  -- Final aggregation: collapse all per-match rows into one row per team+season
  SELECT
    season_id,
    team_id,
    sum(match_points) AS total_points,
    sum(won)          AS matches_won,
    count(*)          AS matches_played
  FROM team_scores_raw
  GROUP BY season_id, team_id
)
SELECT
  ts.season_id,
  ts.team_id,
  t.name  AS team_name,
  ts.total_points,
  ts.matches_won,
  ts.matches_played,
  rank() OVER (PARTITION BY ts.season_id ORDER BY ts.total_points DESC) AS rank
FROM team_scores ts
JOIN teams t ON t.id = ts.team_id;


-- Apply the same fix to team_leaderboard view
CREATE OR REPLACE VIEW public.team_leaderboard AS
WITH flat_points AS (
  SELECT
    m.season_id, m.id AS match_id,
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
  WHERE m.status = 'completed' AND pm.points IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.player_id AND team_id = m.home_team_id)
      OR EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.player_id AND team_id = m.away_team_id)
      OR EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.opponent_id AND team_id = m.home_team_id)
      OR EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.opponent_id AND team_id = m.away_team_id)
    )
  UNION ALL
  SELECT
    m.season_id, m.id AS match_id,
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
  WHERE m.status = 'completed' AND pm.opponent_points IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.player_id AND team_id = m.home_team_id)
      OR EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.player_id AND team_id = m.away_team_id)
      OR EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.opponent_id AND team_id = m.home_team_id)
      OR EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.opponent_id AND team_id = m.away_team_id)
    )
),
match_team_ranked AS (
  SELECT season_id, match_id, team_id, points,
    row_number() OVER (PARTITION BY match_id, team_id ORDER BY points DESC) AS rn
  FROM flat_points
  WHERE team_id IS NOT NULL
),
match_team_scores AS (
  SELECT season_id, match_id, team_id, sum(points) AS team_score
  FROM match_team_ranked WHERE rn <= 4
  GROUP BY season_id, match_id, team_id
),
match_results AS (
  SELECT home.season_id, home.match_id,
    home.team_id AS home_team_id, away.team_id AS away_team_id,
    home.team_score AS home_score, away.team_score AS away_score
  FROM match_team_scores home
  JOIN matches m ON m.id = home.match_id AND m.home_team_id = home.team_id
  JOIN match_team_scores away ON away.match_id = home.match_id AND away.team_id = m.away_team_id
),
team_scores_raw AS (
  SELECT season_id, home_team_id AS team_id, home_score AS match_points,
    CASE WHEN home_score > away_score THEN 1 ELSE 0 END AS won
  FROM match_results
  UNION ALL
  SELECT season_id, away_team_id AS team_id, away_score AS match_points,
    CASE WHEN away_score > home_score THEN 1 ELSE 0 END AS won
  FROM match_results
),
team_scores AS (
  SELECT
    season_id,
    team_id,
    sum(match_points) AS total_points,
    sum(won)          AS matches_won,
    count(*)          AS matches_played
  FROM team_scores_raw
  GROUP BY season_id, team_id
)
SELECT ts.season_id, ts.team_id, t.name AS team_name,
  ts.total_points, ts.matches_won, ts.matches_played,
  rank() OVER (PARTITION BY ts.season_id ORDER BY ts.total_points DESC) AS rank
FROM team_scores ts
JOIN teams t ON t.id = ts.team_id;
