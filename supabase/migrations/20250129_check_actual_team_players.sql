-- Check the actual team_players table structure
-- The constraint name suggests 'rank' but it's probably 'position'

-- Show the actual table structure
SELECT 
  column_name, 
  data_type, 
  is_nullable,
  column_default
FROM information_schema.columns 
WHERE table_name = 'team_players' 
AND table_schema = 'public'
ORDER BY ordinal_position;

-- Show the actual constraints
SELECT 
  conname as constraint_name,
  contype as constraint_type,
  pg_get_constraintdef(oid) as definition
FROM pg_constraint 
WHERE conrelid = 'public.team_players'::regclass;

-- Check if there's existing data
SELECT 
  team_id,
  player_id,
  position,
  created_at
FROM team_players 
LIMIT 5;
