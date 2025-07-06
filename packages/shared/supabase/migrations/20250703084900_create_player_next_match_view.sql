-- Drop the view if it exists
DROP VIEW IF EXISTS player_next_match_view;

-- Create view for showing player's next match (InProgress first, then Upcoming)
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
    c.name AS course_name,
    p.name AS player_name,
    p.index AS player_handicap,
    o.name AS opponent_name,
    o.index AS opponent_handicap,
    pt.team_id,
    pt.team_name,
    ot.team_id AS opponent_team_id,
    ot.team_name AS opponent_team_name,
    CASE
      WHEN m.status = 'in_progress' THEN 1
      WHEN m.status = 'scheduled' OR m.status = 'upcoming' THEN 2
      ELSE 3
    END AS status_priority,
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
    LEFT JOIN LATERAL (
      SELECT tp.team_id, t.name AS team_name
      FROM team_players tp
      JOIN teams t ON tp.team_id = t.id
      WHERE tp.player_id = p.id AND (tp.team_id = m.home_team_id OR tp.team_id = m.away_team_id)
      LIMIT 1
    ) pt ON true
    LEFT JOIN LATERAL (
      SELECT tp.team_id, t.name AS team_name
      FROM team_players tp
      JOIN teams t ON tp.team_id = t.id
      WHERE tp.player_id = o.id AND (tp.team_id = m.home_team_id OR tp.team_id = m.away_team_id)
      LIMIT 1
    ) ot ON true
  WHERE 
    m.status IN ('in_progress', 'scheduled', 'upcoming')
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
