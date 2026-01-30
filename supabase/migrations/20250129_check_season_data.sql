-- Check for existing data in the specific season
-- This will help identify what's causing the constraint violation

-- Check existing teams for this season
SELECT 
  id,
  name,
  created_at
FROM teams 
WHERE season_id = 'bbe1d126-9668-4fe0-ad3c-679641def27d'
ORDER BY created_at;

-- Check existing team_players for teams in this season
SELECT 
  tp.team_id,
  tp.player_id,
  tp.position,
  tp.created_at,
  t.name as team_name,
  p.name as player_name
FROM team_players tp
JOIN teams t ON tp.team_id = t.id
JOIN players p ON tp.player_id = p.id
WHERE t.season_id = 'bbe1d126-9668-4fe0-ad3c-679641def27d'
ORDER BY tp.created_at;

-- Check for existing draft for this season
SELECT 
  id,
  status,
  team_count,
  draft_date,
  created_at
FROM drafts 
WHERE season_id = 'bbe1d126-9668-4fe0-ad3c-679641def27d';
