-- Test query to check for eligible next matches for a specific player
SELECT 
  pm.id as player_match_id,
  pm.player_id,
  pm.match_id,
  m.status,
  m.date,
  p.name as player_name,
  c.name as course_name,
  o.name as opponent_name,
  CASE 
    WHEN m.status = 'InProgress' THEN 1
    WHEN m.status = 'Scheduled' THEN 2
    WHEN m.status = 'Pending' THEN 2
    ELSE 3
  END as status_priority
FROM player_matches pm
JOIN matches m ON pm.match_id = m.id
JOIN courses c ON m.course_id = c.id
JOIN players p ON pm.player_id = p.id
LEFT JOIN players o ON pm.opponent_id = o.id
WHERE 
  pm.player_id = '11da65b4-c968-4aca-9f03-612a00956c51' -- The ID from the logs
  AND m.status IN ('InProgress', 'Scheduled', 'Pending')
ORDER BY status_priority, m.date;
