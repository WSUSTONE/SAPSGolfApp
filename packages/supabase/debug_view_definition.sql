-- Script to inspect the current player_matches_extended view definition
-- This will help us understand why the view is out of sync with the table

-- Check the current view definition
SELECT 
    schemaname,
    viewname,
    definition
FROM pg_views 
WHERE viewname = 'player_matches_extended';

-- Also check if there are any columns that might be causing confusion
SELECT 
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_name = 'player_matches_extended'
ORDER BY ordinal_position;

-- Compare with the actual player_matches table structure
SELECT 
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_name = 'player_matches'
AND column_name IN ('player_handicap', 'opponent_handicap')
ORDER BY ordinal_position;

-- Sample data comparison to see the actual values
SELECT 
    pm.id,
    pm.player_handicap as table_player_hcp,
    pm.opponent_handicap as table_opponent_hcp,
    pme.player_handicap as view_player_hcp,
    pme.opponent_handicap as view_opponent_hcp,
    p1.handicap_index as player_index,
    p2.handicap_index as opponent_index
FROM player_matches pm
LEFT JOIN player_matches_extended pme ON pm.id = pme.id
LEFT JOIN players p1 ON pm.player_id = p1.id  
LEFT JOIN players p2 ON pm.opponent_id = p2.id
WHERE pm.player_handicap IS NOT NULL 
AND pm.opponent_handicap IS NOT NULL
LIMIT 5;
