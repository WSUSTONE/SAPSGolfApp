-- RPC function to update both players' points in a match
-- This is called from the scorecard after points are calculated there

CREATE OR REPLACE FUNCTION update_match_points(
  p_player_match_id UUID,
  p_player_points NUMERIC,
  p_opponent_points NUMERIC
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_match_id UUID;
  v_position INTEGER;
  v_opponent_match_id UUID;
BEGIN
  -- Get the match_id and position from the player_match
  SELECT match_id, position 
  INTO v_match_id, v_position
  FROM player_matches 
  WHERE id = p_player_match_id;
  
  IF v_match_id IS NULL THEN
    RAISE EXCEPTION 'Player match not found: %', p_player_match_id;
  END IF;
  
  -- Update the player's points
  UPDATE player_matches 
  SET 
    points = p_player_points,
    updated_at = NOW()
  WHERE id = p_player_match_id;
  
  -- Find the opponent's player_match record (same match_id and position)
  SELECT id INTO v_opponent_match_id
  FROM player_matches 
  WHERE match_id = v_match_id 
    AND position = v_position 
    AND id != p_player_match_id;
  
  -- Update the opponent's points if found
  IF v_opponent_match_id IS NOT NULL THEN
    UPDATE player_matches 
    SET 
      points = p_opponent_points,
      updated_at = NOW()
    WHERE id = v_opponent_match_id;
  END IF;
  
  -- Update the match's team scores if both players are complete
  -- This will be useful for the overall team standings
  UPDATE matches 
  SET 
    updated_at = NOW()
  WHERE id = v_match_id;
  
  RETURN TRUE;
  
EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Error updating match points: %', SQLERRM;
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION update_match_points(UUID, NUMERIC, NUMERIC) TO authenticated;
