-- Script to add a test match to verify the player_next_match_view and get_player_next_match functionality
-- Replace PLAYER_ID with the actual user ID from your session if needed
-- This script adds an InProgress match for testing purposes

-- Step 1: Get the player ID if it's not provided (uncommenting if you want to use a specific test user)
-- \set PLAYER_ID '''11da65b4-c968-4aca-9f03-612a00956c51'''

-- Step 2: Find the player's team
WITH player_team AS (
  SELECT team_id 
  FROM team_players
  WHERE player_id = :'PLAYER_ID'
  LIMIT 1
),
-- Step 3: Find another team to compete against
other_team AS (
  SELECT id 
  FROM teams 
  WHERE id NOT IN (
    SELECT team_id FROM team_players
    WHERE player_id = :'PLAYER_ID'
  )
  LIMIT 1
),
-- Step 4: Find an opponent player from the other team
opponent AS (
  SELECT p.id
  FROM players p
  JOIN team_players tp ON p.id = tp.player_id
  JOIN other_team ot ON tp.team_id = ot.id
  LIMIT 1
),
-- Step 5: Find a course
course AS (
  SELECT id FROM courses LIMIT 1
),
-- Step 6: Create the match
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
    (SELECT id FROM course),
    (SELECT team_id FROM player_team),
    (SELECT id FROM other_team),
    'InProgress',
    1
  RETURNING id
)
-- Step 7: Create the player match connection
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
  :'PLAYER_ID',
  (SELECT id FROM opponent),
  1,
  '10:00 AM',
  'Front'
);

-- Step 8: Verify the match was created and is visible in the view
SELECT * FROM player_next_match_view WHERE player_id = :'PLAYER_ID';

-- Step 9: Verify the RPC returns the expected match
SELECT * FROM get_player_next_match(:'PLAYER_ID');
