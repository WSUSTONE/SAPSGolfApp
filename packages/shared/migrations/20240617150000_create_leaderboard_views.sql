-- Create player leaderboard view
CREATE OR REPLACE VIEW player_leaderboard_view AS
WITH player_stats AS (
  SELECT 
    p.id AS player_id,
    p.name AS player_name,
    p.index AS player_index,
    t.id AS team_id,
    t.name AS team_name,
    tp.position AS team_position,
    COUNT(pm.id) AS matches_played,
    COALESCE(SUM(CASE WHEN pm.points > 6 THEN 1 ELSE 0 END), 0) AS matches_won,
    COALESCE(SUM(pm.points), 0) AS total_points,
    COALESCE(AVG(pm.points), 0) AS average_points,
    COALESCE(AVG(pm.gross_score), 0) AS average_gross_score,
    COALESCE(AVG(pm.net_score), 0) AS average_net_score,
    MIN(pm.gross_score) AS low_gross_score,
    MIN(pm.net_score) AS low_net_score
  FROM players p
  LEFT JOIN team_players tp ON p.id = tp.player_id
  LEFT JOIN teams t ON tp.team_id = t.id
  LEFT JOIN player_matches pm ON p.id = pm.player_id
  GROUP BY p.id, p.name, p.index, t.id, t.name, tp.position
)
SELECT 
  player_id,
  player_name,
  player_index,
  team_id,
  team_name,
  team_position,
  matches_played,
  matches_won,
  total_points,
  average_points,
  average_gross_score,
  average_net_score,
  low_gross_score,
  low_net_score,
  RANK() OVER (PARTITION BY team_position ORDER BY total_points DESC) AS position_rank,
  RANK() OVER (ORDER BY total_points DESC) AS overall_rank
FROM player_stats;

-- Create team leaderboard view
CREATE OR REPLACE VIEW team_leaderboard_view AS
WITH team_stats AS (
  SELECT 
    t.id AS team_id,
    t.name AS team_name,
    t.season_id,
    COUNT(DISTINCT m.id) AS matches_played,
    COUNT(DISTINCT CASE WHEN m.home_team_id = t.id AND m.home_team_score > m.away_team_score THEN m.id
                        WHEN m.away_team_id = t.id AND m.away_team_score > m.home_team_score THEN m.id END) AS matches_won,
    COALESCE(SUM(CASE WHEN m.home_team_id = t.id THEN m.home_team_score ELSE 0 END), 0) +
    COALESCE(SUM(CASE WHEN m.away_team_id = t.id THEN m.away_team_score ELSE 0 END), 0) AS total_points,
    COUNT(DISTINCT tp.player_id) AS player_count
  FROM teams t
  LEFT JOIN matches m ON (m.home_team_id = t.id OR m.away_team_id = t.id) AND m.status = 'completed'
  LEFT JOIN team_players tp ON t.id = tp.team_id
  GROUP BY t.id, t.name, t.season_id
)
SELECT 
  team_id,
  team_name,
  season_id,
  matches_played,
  matches_won,
  total_points,
  player_count,
  RANK() OVER (PARTITION BY season_id ORDER BY total_points DESC) AS rank,
  ROUND((matches_won::numeric / NULLIF(matches_played, 0)) * 100, 2) AS win_percentage
FROM team_stats;
