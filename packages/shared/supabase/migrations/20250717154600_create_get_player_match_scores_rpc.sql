-- Function to get scores for a player in a match
CREATE OR REPLACE FUNCTION public.get_player_match_scores(
  p_player_match_id UUID
) RETURNS TABLE (
  id UUID,
  match_id UUID,
  player_id UUID,
  hole_number INTEGER,
  gross_score INTEGER,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
) LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_match_id UUID;
  v_player_id UUID;
BEGIN
  -- Get the match_id and player_id from player_matches
  SELECT pm.match_id, pm.player_id INTO v_match_id, v_player_id
  FROM player_matches pm
  WHERE pm.id = p_player_match_id;
  
  -- Return scores using match_id and player_id
  RETURN QUERY
  SELECT 
    s.id,
    s.match_id,
    s.player_id,
    s.hole_number,
    s.gross_score,
    s.created_at,
    s.updated_at
  FROM 
    scores s
  WHERE 
    s.match_id = v_match_id AND s.player_id = v_player_id
  ORDER BY 
    s.hole_number;
  
  -- If no scores found, an empty set is returned by default
END;
$$;

-- Grant access to the function
GRANT EXECUTE ON FUNCTION public.get_player_match_scores TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_match_scores TO service_role;
