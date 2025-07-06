-- First, check the status of the existing match
SELECT id, status, date
FROM matches
WHERE id = 'fd1de4de-ff61-4a27-a00c-c344e40be5f7';

-- If the status is 'completed', update it to 'in_progress' for testing
UPDATE matches
SET status = 'in_progress'
WHERE id = 'fd1de4de-ff61-4a27-a00c-c344e40be5f7'
AND status = 'completed'
RETURNING id, status;

-- Verify that the view now returns data
SELECT *
FROM player_next_match_view 
WHERE player_id = '11da65b4-c968-4aca-9f03-612a00956c51';

-- Verify the RPC also returns data
SELECT *
FROM get_player_next_match('11da65b4-c968-4aca-9f03-612a00956c51');
