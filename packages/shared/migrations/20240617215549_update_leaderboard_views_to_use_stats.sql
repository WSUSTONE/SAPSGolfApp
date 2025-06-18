-- Update player leaderboard view to use player_statistics_base
CREATE OR REPLACE VIEW player_leaderboard_view AS
WITH player_rankings AS (
  SELECT 
    psb.player_id,
    psb.player_name,
    p.index AS player_index,
    t.id AS team_id,
    t.name AS team_name,
    tp.position AS team_position,
    psb.matches_played,
    -- Calculate matches_won based on points (6.5+ points is a win)
    ROUND(psb.total_points / 9.0, 0)::int AS matches_won,
    psb.total_points,
    psb.average_points,
    psb.average_gross_score,
    psb.average_net_score,
    -- We don't have low scores in player_statistics_base, so we'll use NULL
    NULL::integer AS low_gross_score,
    NULL::integer AS low_net_score,
    -- Calculate ranks
    RANK() OVER (PARTITION BY tp.position ORDER BY psb.total_points DESC) AS position_rank,
    RANK() OVER (ORDER BY psb.total_points DESC) AS overall_rank
  FROM player_statistics_base psb
  JOIN players p ON psb.player_id = p.id
  LEFT JOIN team_players tp ON p.id = tp.player_id
  LEFT JOIN teams t ON tp.team_id = t.id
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
  position_rank,
  overall_rank
FROM player_rankings;

-- Update team leaderboard view to use player_statistics_base
CREATE OR REPLACE VIEW team_leaderboard_view AS
WITH team_stats AS (
  SELECT 
    t.id AS team_id,
    t.name AS team_name,
    t.season_id,
    COUNT(DISTINCT psb.player_id) AS player_count,
    COALESCE(SUM(psb.matches_played), 0) AS matches_played,
    COALESCE(SUM(ROUND(psb.total_points / 9.0, 0)::int), 0) AS matches_won,
    COALESCE(SUM(psb.total_points), 0) AS total_points
  FROM teams t
  LEFT JOIN team_players tp ON t.id = tp.team_id
  LEFT JOIN player_statistics_base psb ON tp.player_id = psb.player_id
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
  CASE 
    WHEN matches_played > 0 THEN ROUND((matches_won::numeric / matches_played) * 100, 2)
    ELSE 0 
  END AS win_percentage
FROM team_stats;

-- Create a function to refresh the materialized views
CREATE OR REPLACE FUNCTION refresh_leaderboard()
RETURNS void AS $$
BEGIN
  -- No need to refresh views as they are not materialized
  -- But we can add any additional logic here if needed
  RETURN;
END;
$$ LANGUAGE plpgsql;
