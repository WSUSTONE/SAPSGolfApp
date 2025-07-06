-- Comprehensive fix for upcoming matches issue

-- 1. Check match status and update if needed
SELECT id, status, date, home_team_id, away_team_id 
FROM matches 
WHERE id = 'fd1de4de-ff61-4a27-a00c-c344e40be5f7';

-- Update to a valid status if needed
UPDATE matches 
SET status = 'upcoming' 
WHERE id = 'fd1de4de-ff61-4a27-a00c-c344e40be5f7'
AND status NOT IN ('in_progress', 'scheduled', 'upcoming');

-- 2. Check for required course data
SELECT c.id, c.name 
FROM matches m
LEFT JOIN courses c ON m.course_id = c.id
WHERE m.id = 'fd1de4de-ff61-4a27-a00c-c344e40be5f7';

-- 3. Check for player data
SELECT p.id, p.name, p.index
FROM player_matches pm
JOIN players p ON pm.player_id = p.id OR pm.opponent_id = p.id
WHERE pm.match_id = 'fd1de4de-ff61-4a27-a00c-c344e40be5f7';

-- 4. Check team associations (critical for lateral joins)
WITH match_teams AS (
  SELECT 
    id, 
    home_team_id, 
    away_team_id 
  FROM matches 
  WHERE id = 'fd1de4de-ff61-4a27-a00c-c344e40be5f7'
)
SELECT 
  p.id AS player_id, 
  p.name, 
  tp.team_id,
  t.name AS team_name,
  CASE 
    WHEN tp.team_id = mt.home_team_id THEN 'home'
    WHEN tp.team_id = mt.away_team_id THEN 'away'
    ELSE 'not_in_match'
  END AS team_role
FROM player_matches pm
JOIN players p ON pm.player_id = p.id OR pm.opponent_id = p.id
LEFT JOIN team_players tp ON p.id = tp.player_id
LEFT JOIN teams t ON tp.team_id = t.id
CROSS JOIN match_teams mt
WHERE pm.match_id = 'fd1de4de-ff61-4a27-a00c-c344e40be5f7';

-- 5. Fix missing team assignments if needed
DO $$
DECLARE
  home_team_id UUID;
  away_team_id UUID;
  player_id UUID = '11da65b4-c968-4aca-9f03-612a00956c51';
  opponent_id UUID = '6f1e9866-b7fb-4e65-8eea-bf6c8024ed61';
BEGIN
  -- Get team IDs from the match
  SELECT 
    m.home_team_id, 
    m.away_team_id 
  INTO 
    home_team_id, 
    away_team_id
  FROM matches m
  WHERE m.id = 'fd1de4de-ff61-4a27-a00c-c344e40be5f7';

  -- Ensure player is in home team
  IF NOT EXISTS (
    SELECT 1 FROM team_players 
    WHERE player_id = player_id 
    AND team_id = home_team_id
  ) THEN
    INSERT INTO team_players (player_id, team_id, position)
    VALUES (player_id, home_team_id, 1);
    RAISE NOTICE 'Added player % to home team %', player_id, home_team_id;
  END IF;

  -- Ensure opponent is in away team
  IF NOT EXISTS (
    SELECT 1 FROM team_players 
    WHERE player_id = opponent_id 
    AND team_id = away_team_id
  ) THEN
    INSERT INTO team_players (player_id, team_id, position)
    VALUES (opponent_id, away_team_id, 1);
    RAISE NOTICE 'Added player % to away team %', opponent_id, away_team_id;
  END IF;
END $$;

-- 6. Verify the view now contains the expected match
SELECT *
FROM player_next_match_view
WHERE player_id = '11da65b4-c968-4aca-9f03-612a00956c51';
