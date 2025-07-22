-- Create a function to calculate points for a hole
-- This replicates the point calculation logic from the frontend
CREATE OR REPLACE FUNCTION calc_point_value(
  p_hole_number integer,
  p_player_id uuid,
  p_player_gross_score integer,
  p_opponent_gross_score integer,
  p_player_handicap numeric,
  p_opponent_handicap numeric
)
RETURNS numeric AS $$
DECLARE
  player_net_score integer;
  opponent_net_score integer;
  player_gets_stroke boolean;
  opponent_gets_stroke boolean;
  course_hole record;
  point_value numeric;
BEGIN
  -- Default point value
  point_value := 0;
  
  -- If any score is null, return 0 points
  IF p_player_gross_score IS NULL OR p_opponent_gross_score IS NULL THEN
    RETURN 0;
  END IF;

  -- Get the stroke index for this hole
  SELECT * INTO course_hole 
  FROM course_holes ch
  JOIN scores s ON s.course_id = ch.course_id
  WHERE s.hole_number = p_hole_number 
    AND s.player_id = p_player_id 
    AND s.match_id = (
      SELECT match_id FROM scores WHERE player_id = p_player_id AND hole_number = p_hole_number LIMIT 1
    )
    AND ch.hole_number = p_hole_number
  LIMIT 1;
  
  -- Determine if player gets a stroke on this hole
  -- This is a simplified version assuming 9-hole matches
  player_gets_stroke := (p_player_handicap > 0 AND course_hole.stroke_index <= p_player_handicap);
  opponent_gets_stroke := (p_opponent_handicap > 0 AND course_hole.stroke_index <= p_opponent_handicap);
  
  -- Calculate net scores
  player_net_score := p_player_gross_score - CASE WHEN player_gets_stroke THEN 1 ELSE 0 END;
  opponent_net_score := p_opponent_gross_score - CASE WHEN opponent_gets_stroke THEN 1 ELSE 0 END;

  -- Determine point value based on net scores
  IF player_net_score < opponent_net_score THEN
    point_value := 1;  -- Player wins hole
  ELSIF player_net_score > opponent_net_score THEN
    point_value := 0;  -- Player loses hole
  ELSE
    point_value := 0.5;  -- Tie
  END IF;

  RETURN point_value;
END;
$$ LANGUAGE plpgsql;
