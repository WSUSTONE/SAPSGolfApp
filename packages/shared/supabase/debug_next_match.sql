-- Part 1: Test direct query against player_next_match_view
SELECT COUNT(*) AS total_eligible_matches
FROM player_next_match_view
WHERE player_id = '11da65b4-c968-4aca-9f03-612a00956c51';

-- Part 2: Test RPC function
SELECT * FROM get_player_next_match('11da65b4-c968-4aca-9f03-612a00956c51');

-- Part 3: Examine raw match data for this player
SELECT 
  pm.id as player_match_id,
  pm.player_id,
  pm.match_id,
  m.status,
  m.date,
  p.name as player_name
FROM player_matches pm
JOIN matches m ON pm.match_id = m.id
JOIN players p ON pm.player_id = p.id
WHERE pm.player_id = '11da65b4-c968-4aca-9f03-612a00956c51';

-- Part 4: Check match statuses
SELECT 
  status, 
  COUNT(*) as count
FROM matches
GROUP BY status;

-- Part 5: Show schema of player_matches_extended view 
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'player_matches_extended';

-- Part 6: Add a test "InProgress" match if needed
/* 
-- Only uncomment and run this if no eligible matches exist
WITH new_match AS (
  INSERT INTO matches (date, course_id, home_team_id, away_team_id, status, week_number)
  SELECT 
    CURRENT_DATE, 
    (SELECT id FROM courses LIMIT 1),
    (SELECT team_id FROM team_players WHERE player_id = '11da65b4-c968-4aca-9f03-612a00956c51' LIMIT 1),
    (SELECT id FROM teams WHERE id NOT IN (SELECT team_id FROM team_players WHERE player_id = '11da65b4-c968-4aca-9f03-612a00956c51') LIMIT 1),
    'InProgress',
    1
  RETURNING id
), opponent_player AS (
  SELECT p.id
  FROM players p
  JOIN team_players tp ON p.id = tp.player_id
  WHERE tp.team_id = (SELECT away_team_id FROM new_match)
  LIMIT 1
)
INSERT INTO player_matches (match_id, player_id, opponent_id, position)
VALUES (
  (SELECT id FROM new_match),
  '11da65b4-c968-4aca-9f03-612a00956c51',
  (SELECT id FROM opponent_player),
  1
);
*/
