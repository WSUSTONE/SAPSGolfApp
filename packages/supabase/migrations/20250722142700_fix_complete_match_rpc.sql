-- Fix complete_match RPC function to only update columns that exist in player_matches table
CREATE OR REPLACE FUNCTION complete_match(
  p_player_match_id UUID,
  p_opponent_match_id UUID,
  p_player_gross_total INTEGER,
  p_player_net_total INTEGER,
  p_opponent_gross_total INTEGER,
  p_opponent_net_total INTEGER,
  p_player_points NUMERIC,
  p_opponent_points NUMERIC
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result JSON;
BEGIN
  -- Update player's match record (player_id fields + opponent data in opponent fields)
  UPDATE player_matches 
  SET 
    status = 'completed',
    gross_score = p_player_gross_total,
    net_score = p_player_net_total,
    points = p_player_points,
    opponent_gross_score = p_opponent_gross_total,
    opponent_net_score = p_opponent_net_total,
    opponent_points = p_opponent_points,
    updated_at = NOW()
  WHERE id = p_player_match_id;
  
  -- Update opponent's match record (opponent becomes player, original player becomes opponent)
  UPDATE player_matches 
  SET 
    status = 'completed',
    gross_score = p_opponent_gross_total,
    net_score = p_opponent_net_total,
    points = p_opponent_points,
    opponent_gross_score = p_player_gross_total,
    opponent_net_score = p_player_net_total,
    opponent_points = p_player_points,
    updated_at = NOW()
  WHERE id = p_opponent_match_id;
  
  -- Return success result
  result := json_build_object(
    'success', true,
    'player_net_total', p_player_net_total,
    'opponent_net_total', p_opponent_net_total,
    'message', 'Match completed successfully'
  );
  
  RETURN result;
  
EXCEPTION
  WHEN OTHERS THEN
    -- Return error result
    result := json_build_object(
      'success', false,
      'error', SQLERRM
    );
    RETURN result;
END;
$$;

-- Grant execute permissions to authenticated users
GRANT EXECUTE ON FUNCTION complete_match(UUID, UUID, INTEGER, INTEGER, INTEGER, INTEGER, NUMERIC, NUMERIC) TO authenticated;
