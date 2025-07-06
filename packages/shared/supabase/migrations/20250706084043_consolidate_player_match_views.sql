-- Migration to consolidate player match views
-- Removes the redundant player_next_match_view and uses player_matches_extended instead

-- Drop the redundant view and its function
DROP FUNCTION IF EXISTS get_player_next_match(UUID);
DROP VIEW IF EXISTS player_next_match_view;


-- Create a replacement function that uses player_matches_extended
CREATE OR REPLACE FUNCTION get_player_next_match(p_player_id UUID)
RETURNS TABLE (
    id UUID,
    match_id UUID,
    player_id UUID,
    opponent_id UUID,
    date DATE,
    status TEXT,
    tee_time TIMESTAMP WITH TIME ZONE,
    nine_played TEXT,
    tee_id UUID,
    "position" INTEGER,
    course_id UUID,
    course_name TEXT,
    player_name TEXT,
    player_handicap NUMERIC,
    opponent_name TEXT,
    opponent_handicap NUMERIC,
    team_id UUID,
    team_name TEXT,
    opponent_team_id UUID,
    opponent_team_name TEXT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    pme.id,
    pme.match_id,
    pme.player_id,
    pme.opponent_id,
    pme.date,
    pme.status,
    pme.tee_time,
    pme.nine_played,
    pme.tee_id,
    pme."position",
    pme.course_id,
    pme.course_name,
    pme.player_name,
    pme.player_index AS player_handicap,
    pme.opponent_name,
    pme.opponent_index AS opponent_handicap,
    pme.team_id,
    pme.team_name,
    pme.opponent_team_id,
    pme.opponent_team_name
  FROM player_matches_extended pme
  WHERE pme.player_id = p_player_id
  AND pme.status IN ('in_progress', 'scheduled', 'upcoming')
  ORDER BY 
    CASE
      WHEN pme.status = 'in_progress' THEN 1
      WHEN pme.status = 'scheduled' OR pme.status = 'upcoming' THEN 2
      ELSE 3
    END,
    pme.date,
    pme.tee_time
  LIMIT 1;
END;
$$;

-- Add comment to explain the change
COMMENT ON FUNCTION get_player_next_match(UUID) IS 'Returns the player''s next match using the player_matches_extended view instead of a dedicated view';
