-- First, check the status of the existing match
SELECT id, status, date, home_team_id, away_team_id
FROM matches
WHERE id = 'fd1de4de-ff61-4a27-a00c-c344e40be5f7';

-- Check if there are any non-completed matches for this player
SELECT m.id, m.status, m.date
FROM player_matches pm
JOIN matches m ON pm.match_id = m.id
WHERE pm.player_id = '11da65b4-c968-4aca-9f03-612a00956c51'
  AND m.status IN ('InProgress', 'Scheduled', 'Pending');

-- Add a test match with 'InProgress' status
WITH match_info AS (
  SELECT 
    m.course_id,
    m.home_team_id,
    m.away_team_id
  FROM matches m
  WHERE m.id = 'fd1de4de-ff61-4a27-a00c-c344e40be5f7'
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
    course_id,
    home_team_id,
    away_team_id,
    'InProgress',  -- Using InProgress status to ensure it appears as a next match
    1
  FROM match_info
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
SELECT 
  new_match.id,
  '11da65b4-c968-4aca-9f03-612a00956c51',
  '6f1e9866-b7fb-4e65-8eea-bf6c8024ed61',  -- Using the same opponent from existing match
  1,
  '10:00 AM',
  'Front'
FROM new_match;

-- Verify the new match was created and appears in the view
SELECT * FROM player_next_match_view 
WHERE player_id = '11da65b4-c968-4aca-9f03-612a00956c51';
