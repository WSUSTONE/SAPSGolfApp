-- Drop the existing view
DROP VIEW IF EXISTS player_next_match_view;

-- Create an updated view that properly handles team associations
CREATE VIEW player_next_match_view AS
WITH ranked_matches AS (
  SELECT 
    pm.id AS player_match_id,
    pm.player_id,
    pm.opponent_id,
    pm.tee_time,
    pm.nine_played,
    pm.tee_id,
    pm.position,
    m.id AS match_id,
    m.date,
    m.course_id,
    m.status,
    m.week_number,
    m.home_team_id,
    m.away_team_id,
    c.name AS course_name,
    p.name AS player_name,
    p.index AS player_handicap,
    o.name AS opponent_name,
    o.index AS opponent_handicap,
    -- Get player team data
    pteam.id AS team_id,
    pteam.name AS team_name,
    -- Get opponent team data
    oteam.id AS opponent_team_id,
    oteam.name AS opponent_team_name,
    -- Priority for sorting
    CASE
      WHEN m.status = 'in_progress' THEN 1
      WHEN m.status = 'scheduled' OR m.status = 'upcoming' THEN 2
      ELSE 3
    END AS status_priority,
    -- Row number for filtering to the next match
    ROW_NUMBER() OVER (
      PARTITION BY pm.player_id 
      ORDER BY 
        CASE
          WHEN m.status = 'in_progress' THEN 1
          WHEN m.status = 'scheduled' OR m.status = 'upcoming' THEN 2
          ELSE 3
        END,
        m.date,
        m.week_number
    ) AS rank
  FROM 
    player_matches pm
    JOIN matches m ON pm.match_id = m.id
    JOIN courses c ON m.course_id = c.id
    JOIN players p ON pm.player_id = p.id
    LEFT JOIN players o ON pm.opponent_id = o.id
    -- Simple joins for team information (instead of LATERAL joins)
    LEFT JOIN team_players ptp ON p.id = ptp.player_id
    LEFT JOIN teams pteam ON ptp.team_id = pteam.id
    LEFT JOIN team_players otp ON o.id = otp.player_id
    LEFT JOIN teams oteam ON otp.team_id = oteam.id
  WHERE 
    m.status IN ('in_progress', 'scheduled', 'upcoming')
    -- Filter to ensure we only get players from the teams in this match
    AND ((pteam.id = m.home_team_id AND oteam.id = m.away_team_id) 
         OR (pteam.id = m.away_team_id AND oteam.id = m.home_team_id))
)
SELECT *
FROM ranked_matches
WHERE rank = 1;

-- Create a function to get a player's next match
CREATE OR REPLACE FUNCTION get_player_next_match(p_player_id UUID)
RETURNS SETOF player_next_match_view
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT * FROM player_next_match_view
  WHERE player_id = p_player_id;
END;
$$;
