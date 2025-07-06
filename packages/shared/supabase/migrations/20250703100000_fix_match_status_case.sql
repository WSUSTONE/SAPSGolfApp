-- Fix the player_next_match_view to use correct status values matching the enum
-- MatchStatus = { Scheduled = 'scheduled', InProgress = 'in_progress', Completed = 'completed' }

-- First, drop the existing function that depends on the view
DROP FUNCTION IF EXISTS get_player_next_match(p_player_id UUID);

-- Then drop and recreate the view with corrected status values
DROP VIEW IF EXISTS player_next_match_view;

CREATE VIEW player_next_match_view AS
SELECT 
  pm.id as player_match_id,
  pm.player_id,
  pm.opponent_id,
  pm.tee_time,
  pm.nine_played,
  pm.tee_id,
  pm."position",
  m.id as match_id,
  m.date,
  m.course_id,
  m.status,
  m.week_number,
  c.name as course_name,
  p.name as player_name,
  p.index as player_handicap,
  o.name as opponent_name,
  o.index as opponent_handicap,
  pt.team_id,
  pt.team_name,
  ot.team_id as opponent_team_id,
  ot.team_name as opponent_team_name,
  CASE 
    WHEN m.status = 'in_progress' THEN 1
    WHEN m.status = 'scheduled' THEN 2
    ELSE 3
  END as status_priority
FROM player_matches pm
JOIN matches m ON pm.match_id = m.id
JOIN courses c ON m.course_id = c.id
JOIN players p ON pm.player_id = p.id
LEFT JOIN players o ON pm.opponent_id = o.id
LEFT JOIN LATERAL (
    SELECT tp.team_id, t.name AS team_name
    FROM team_players tp
    JOIN teams t ON tp.team_id = t.id
    WHERE tp.player_id = p.id AND (tp.team_id = m.home_team_id OR tp.team_id = m.away_team_id)
    LIMIT 1
) pt ON true
LEFT JOIN LATERAL (
    SELECT tp.team_id, t.name AS team_name
    FROM team_players tp
    JOIN teams t ON tp.team_id = t.id
    WHERE tp.player_id = o.id AND (tp.team_id = m.home_team_id OR tp.team_id = m.away_team_id)
    LIMIT 1
) ot ON true
WHERE m.status IN ('in_progress', 'scheduled');

-- Recreate the function with corrected status logic
CREATE OR REPLACE FUNCTION get_player_next_match(p_player_id UUID)
RETURNS SETOF player_next_match_view
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY 
  SELECT * FROM player_next_match_view
  WHERE player_id = p_player_id
  ORDER BY status_priority, date
  LIMIT 1;
END;
$$;
