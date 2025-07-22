-- Create RPC function to update match points for both players
CREATE OR REPLACE FUNCTION update_match_points(
  p_player_match_id uuid,
  p_player_points numeric(4,1),
  p_opponent_points numeric(4,1)
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_opponent_match_id uuid;
BEGIN
  -- Update the current player's points
  UPDATE player_matches 
  SET 
    points = p_player_points,
    opponent_points = p_opponent_points,
    updated_at = NOW()
  WHERE id = p_player_match_id;
  
  -- Find the opponent's player_match record
  SELECT pm2.id INTO v_opponent_match_id
  FROM player_matches pm1
  JOIN player_matches pm2 ON pm1.match_id = pm2.match_id 
    AND pm1.opponent_id = pm2.player_id 
    AND pm1.player_id = pm2.opponent_id
  WHERE pm1.id = p_player_match_id;
  
  -- Update the opponent's points (swap the values)
  IF v_opponent_match_id IS NOT NULL THEN
    UPDATE player_matches 
    SET 
      points = p_opponent_points,
      opponent_points = p_player_points,
      updated_at = NOW()
    WHERE id = v_opponent_match_id;
  END IF;
  
  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Error updating match points: %', SQLERRM;
    RETURN FALSE;
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION update_match_points(uuid, numeric(4,1), numeric(4,1)) TO authenticated;
