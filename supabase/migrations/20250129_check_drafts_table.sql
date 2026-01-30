-- Check the drafts table structure to diagnose the issue

-- Show all columns in drafts table
SELECT 
  column_name, 
  data_type, 
  is_nullable, 
  column_default
FROM information_schema.columns 
WHERE table_name = 'drafts' 
AND table_schema = 'public'
ORDER BY ordinal_position;

-- Show table constraints
SELECT 
  constraint_name,
  constraint_type
FROM information_schema.table_constraints 
WHERE table_name = 'drafts' 
AND table_schema = 'public';

-- Try a simple insert test (commented out - uncomment to test)
/*
-- Test insert with hardcoded values
INSERT INTO drafts (
  season_id,
  team_count,
  status,
  current_round,
  current_pick_index,
  snake_direction,
  draft_date
) VALUES (
  '00000000-0000-0000-0000-000000000000'::uuid, -- dummy UUID
  12,
  'scheduled',
  1,
  0,
  'forward',
  NOW()
);
*/
