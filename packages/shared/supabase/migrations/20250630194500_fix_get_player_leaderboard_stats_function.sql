-- Drop the existing function to apply corrections
DROP FUNCTION IF EXISTS get_player_leaderboard_stats(UUID);

-- Recreate the function to correctly fetch team_rank
-- This version joins with team_leaderboard_view to get the team's rank,
-- resolving the 'column s.team_rank does not exist' error.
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
    s.player_id,
    s.rank,
    s.total_points as points,
    (SELECT count(*) FROM leaderboard_view) as total_players,
    tlv.rank as team_rank, -- Correctly fetched from team_leaderboard_view
    s.position_in_team,
    s.player_handicap as handicap,
    s.team_id,
    s.team_name
  FROM leaderboard_view s
  LEFT JOIN team_leaderboard_view tlv ON s.team_id = tlv.team_id -- Join to get team rank
  WHERE s.player_id = p_player_id;
END;
$$;
