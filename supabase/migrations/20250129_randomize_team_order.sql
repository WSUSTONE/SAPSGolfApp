-- Randomize team order function
-- This can be called before starting the draft to shuffle team order

CREATE OR REPLACE FUNCTION public.randomize_team_order(
  p_season_id UUID
)
RETURNS JSON AS $$
DECLARE
  v_result JSON;
  v_team_count INTEGER;
BEGIN
  RAISE LOG '🎲 Randomizing team order for season: %', p_season_id;
  
  -- Count teams for this season
  SELECT COUNT(*) INTO v_team_count
  FROM teams
  WHERE season_id = p_season_id;
  
  IF v_team_count = 0 THEN
    RETURN json_build_object('success', false, 'error', 'No teams found for this season');
  END IF;
  
  RAISE LOG '📊 Found % teams to randomize', v_team_count;
  
  -- Update team names with random order numbers
  UPDATE teams t
  SET name = 'Team ' || LPAD(t.new_order::text, 2, '0')
  FROM (
    SELECT 
      id,
      ROW_NUMBER() OVER (ORDER BY random()) as new_order
    FROM teams
    WHERE season_id = p_season_id
  ) t
  WHERE t.id IN (
    SELECT id FROM teams WHERE season_id = p_season_id
  );
  
  RAISE LOG '✅ Team order randomized for % teams', v_team_count;
  
  -- Return success
  v_result := json_build_object(
    'success', true,
    'message', 'Team order randomized successfully',
    'team_count', v_team_count
  );
  
  RETURN v_result;
EXCEPTION WHEN OTHERS THEN
  RAISE LOG '💥 ERROR in randomize_team_order: %', SQLERRM;
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant necessary permissions
GRANT EXECUTE ON FUNCTION public.randomize_team_order TO authenticated;
