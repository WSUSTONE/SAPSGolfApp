-- Fix team_leaderboard_view and team_leaderboard to handle players who have
-- been removed from team_players (e.g. replaced mid-season).
--
-- Previously, if a player was removed from team_players their player_matches
-- rows were excluded entirely from the view, causing their opponent_points
-- (the score the opposing team earned against them) to disappear.
--
-- Fix: when a player is not found in team_players for either team, fall back
-- to the opponent's team membership to infer which team the player was on.
-- e.g. if Ronnie (departed) played against a Kevin White player who is still
-- on the away team, we know Ronnie was on the home team.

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
      -- Player no longer in team_players: infer from opponent's membership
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
      -- Player no longer in team_players: infer from opponent's membership
      WHEN EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.opponent_id AND team_id = m.away_team_id)
        THEN m.away_team_id  -- player was home → opponent_points go to away
      WHEN EXISTS (SELECT 1 FROM team_players WHERE player_id = pm.opponent_id AND team_id = m.home_team_id)
        THEN m.home_team_id  -- player was away → opponent_points go to home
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
team_scores AS (
  SELECT
    season_id,
    home_team_id AS team_id,
    sum(home_score) AS total_points,
    sum(CASE WHEN home_score > away_score THEN 1 ELSE 0 END) AS matches_won,
    count(*) AS matches_played
  FROM match_results
  GROUP BY season_id, home_team_id
  UNION ALL
  SELECT
    season_id,
    away_team_id AS team_id,
    sum(away_score) AS total_points,
    sum(CASE WHEN away_score > home_score THEN 1 ELSE 0 END) AS matches_won,
    count(*) AS matches_played
  FROM match_results
  GROUP BY season_id, away_team_id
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

-- Apply same fix to team_leaderboard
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
team_scores AS (
  SELECT season_id, home_team_id AS team_id, sum(home_score) AS total_points,
    sum(CASE WHEN home_score > away_score THEN 1 ELSE 0 END) AS matches_won,
    count(*) AS matches_played
  FROM match_results GROUP BY season_id, home_team_id
  UNION ALL
  SELECT season_id, away_team_id AS team_id, sum(away_score) AS total_points,
    sum(CASE WHEN away_score > home_score THEN 1 ELSE 0 END) AS matches_won,
    count(*) AS matches_played
  FROM match_results GROUP BY season_id, away_team_id
)
SELECT ts.season_id, ts.team_id, t.name AS team_name,
  ts.total_points, ts.matches_won, ts.matches_played,
  rank() OVER (PARTITION BY ts.season_id ORDER BY ts.total_points DESC) AS rank
FROM team_scores ts
JOIN teams t ON t.id = ts.team_id;
