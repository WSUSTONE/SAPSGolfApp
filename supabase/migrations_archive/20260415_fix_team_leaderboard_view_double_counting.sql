-- Restore team_leaderboard_view and team_leaderboard to the correct definition.
-- A prior attempt to fix double-counting incorrectly removed the UNION ALL for
-- opponent_points. In this data model only ONE player_match row per pair gets
-- scores written (the scorer's row), so pm.points captures the scorer's team and
-- pm.opponent_points captures the opposing team — both are needed.

CREATE OR REPLACE VIEW public.team_leaderboard_view AS
WITH flat_points AS (
  SELECT
    m.season_id,
    m.id AS match_id,
    CASE
      WHEN EXISTS (
        SELECT 1 FROM team_players
        WHERE team_players.player_id = pm.player_id
          AND team_players.team_id = m.home_team_id
      ) THEN m.home_team_id
      ELSE m.away_team_id
    END AS team_id,
    pm.points
  FROM matches m
  JOIN player_matches pm ON pm.match_id = m.id
  WHERE m.status = 'completed'
    AND pm.points IS NOT NULL
    AND (
      EXISTS (
        SELECT 1 FROM team_players
        WHERE team_players.player_id = pm.player_id
          AND team_players.team_id = m.home_team_id
      ) OR EXISTS (
        SELECT 1 FROM team_players
        WHERE team_players.player_id = pm.player_id
          AND team_players.team_id = m.away_team_id
      )
    )
  UNION ALL
  SELECT
    m.season_id,
    m.id AS match_id,
    CASE
      WHEN EXISTS (
        SELECT 1 FROM team_players
        WHERE team_players.player_id = pm.player_id
          AND team_players.team_id = m.home_team_id
      ) THEN m.away_team_id
      ELSE m.home_team_id
    END AS team_id,
    pm.opponent_points AS points
  FROM matches m
  JOIN player_matches pm ON pm.match_id = m.id
  WHERE m.status = 'completed'
    AND pm.opponent_points IS NOT NULL
    AND (
      EXISTS (
        SELECT 1 FROM team_players
        WHERE team_players.player_id = pm.player_id
          AND team_players.team_id = m.home_team_id
      ) OR EXISTS (
        SELECT 1 FROM team_players
        WHERE team_players.player_id = pm.player_id
          AND team_players.team_id = m.away_team_id
      )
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

-- Also restore team_leaderboard (same logic, accidentally had UNION ALL removed)
CREATE OR REPLACE VIEW public.team_leaderboard AS
WITH flat_points AS (
  SELECT
    m.season_id, m.id AS match_id,
    CASE
      WHEN EXISTS (SELECT 1 FROM team_players WHERE team_players.player_id = pm.player_id AND team_players.team_id = m.home_team_id)
        THEN m.home_team_id
      ELSE m.away_team_id
    END AS team_id,
    pm.points
  FROM matches m
  JOIN player_matches pm ON pm.match_id = m.id
  WHERE m.status = 'completed' AND pm.points IS NOT NULL
    AND (EXISTS (SELECT 1 FROM team_players WHERE team_players.player_id = pm.player_id AND team_players.team_id = m.home_team_id)
      OR EXISTS (SELECT 1 FROM team_players WHERE team_players.player_id = pm.player_id AND team_players.team_id = m.away_team_id))
  UNION ALL
  SELECT
    m.season_id, m.id AS match_id,
    CASE
      WHEN EXISTS (SELECT 1 FROM team_players WHERE team_players.player_id = pm.player_id AND team_players.team_id = m.home_team_id)
        THEN m.away_team_id
      ELSE m.home_team_id
    END AS team_id,
    pm.opponent_points AS points
  FROM matches m
  JOIN player_matches pm ON pm.match_id = m.id
  WHERE m.status = 'completed' AND pm.opponent_points IS NOT NULL
    AND (EXISTS (SELECT 1 FROM team_players WHERE team_players.player_id = pm.player_id AND team_players.team_id = m.home_team_id)
      OR EXISTS (SELECT 1 FROM team_players WHERE team_players.player_id = pm.player_id AND team_players.team_id = m.away_team_id))
),
match_team_ranked AS (
  SELECT season_id, match_id, team_id, points,
    row_number() OVER (PARTITION BY match_id, team_id ORDER BY points DESC) AS rn
  FROM flat_points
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
