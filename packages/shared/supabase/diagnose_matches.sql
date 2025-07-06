-- DIAGNOSTIC SCRIPT FOR NEXT MATCH FUNCTIONALITY

-- Step 1: Check if the player_next_match_view exists and its structure
\echo 'CHECKING VIEW STRUCTURE'
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_name = 'player_next_match_view'
ORDER BY ordinal_position;

-- Step 2: Check if there are any non-completed matches in the system at all
\echo '\nCHECKING ACTIVE MATCHES'
SELECT status, COUNT(*) 
FROM matches 
WHERE status != 'Completed' 
GROUP BY status;

-- Step 3: Check if this specific player has any matches assigned
\echo '\nCHECKING PLAYER MATCHES'
SELECT 
  pm.id, 
  m.status, 
  m.date,
  (m.date >= CURRENT_DATE) AS is_upcoming
FROM player_matches pm
JOIN matches m ON pm.match_id = m.id
WHERE pm.player_id = '11da65b4-c968-4aca-9f03-612a00956c51'
ORDER BY m.date DESC
LIMIT 10;

-- Step 4: Examine the match_id values directly to see if they're valid
\echo '\nCHECKING MATCH JOIN VALIDITY'
WITH player_match_ids AS (
  SELECT match_id
  FROM player_matches
  WHERE player_id = '11da65b4-c968-4aca-9f03-612a00956c51'
)
SELECT 
  pmi.match_id,
  CASE WHEN m.id IS NULL THEN 'MISSING' ELSE 'EXISTS' END AS match_status
FROM player_match_ids pmi
LEFT JOIN matches m ON pmi.match_id = m.id
LIMIT 10;

-- Step 5: Try running the actual function that gets player next match
\echo '\nTESTING NEXT MATCH FUNCTION'
SELECT * FROM get_player_next_match('11da65b4-c968-4aca-9f03-612a00956c51');

-- Step 6: Create a test match if needed (commented out by default)
\echo '\nADDING TEST MATCH (only run if needed)'
/*
-- Step 6a: Find the player's team
SELECT team_id, team_name, player_id, player_name  
FROM teams_with_players_view
WHERE player_id = '11da65b4-c968-4aca-9f03-612a00956c51';

-- Step 6b: Find another team to compete against
SELECT id, name FROM teams 
WHERE id NOT IN (
  SELECT team_id FROM team_players
  WHERE player_id = '11da65b4-c968-4aca-9f03-612a00956c51'
)
LIMIT 1;

-- Step 6c: Insert test match
WITH home_team AS (
  SELECT team_id FROM team_players
  WHERE player_id = '11da65b4-c968-4aca-9f03-612a00956c51'
  LIMIT 1
),
away_team AS (
  SELECT id FROM teams 
  WHERE id NOT IN (SELECT team_id FROM home_team)
  LIMIT 1
),
new_match AS (
  INSERT INTO matches (
    date, 
    course_id, 
    home_team_id, 
    away_team_id, 
    status, 
    week_number
  )
  SELECT 
    CURRENT_DATE, 
    (SELECT id FROM courses LIMIT 1),
    (SELECT team_id FROM home_team),
    (SELECT id FROM away_team),
    'InProgress',
    1
  RETURNING id
)
INSERT INTO player_matches (
  match_id, 
  player_id, 
  opponent_id, 
  position, 
  tee_time,
  nine_played
)
VALUES (
  (SELECT id FROM new_match),
  '11da65b4-c968-4aca-9f03-612a00956c51',
  (
    SELECT p.id
    FROM players p
    JOIN team_players tp ON p.id = tp.player_id
    JOIN away_team at ON tp.team_id = at.id
    LIMIT 1
  ),
  1,
  '9:00 AM',
  'Front'
);
*/
