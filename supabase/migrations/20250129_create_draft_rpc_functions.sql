-- Draft System RPC Functions
-- Migration: 20250129_create_draft_rpc_functions.sql

-- Drop existing schedule_draft function if it exists to avoid conflicts
DROP FUNCTION IF EXISTS public.schedule_draft(UUID, INTEGER, TIMESTAMPTZ);

-- Schedule a draft for a specific time
CREATE OR REPLACE FUNCTION public.schedule_draft(
  p_season_id UUID,
  p_team_count INTEGER,
  p_draft_date TIMESTAMPTZ
)
RETURNS JSON AS $$
DECLARE
  v_draft_id UUID;
  v_season_exists BOOLEAN;
  v_active_players_count INTEGER;
  v_required_players INTEGER;
  v_result JSON;
BEGIN
  -- Validate team count
  IF p_team_count NOT IN (8, 12, 16) THEN
    RETURN json_build_object('success', false, 'error', 'Team count must be 8, 12, or 16');
  END IF;

  -- Check if season exists and is active
  SELECT EXISTS(
    SELECT 1 FROM seasons 
    WHERE id = p_season_id AND is_active = true
  ) INTO v_season_exists;
  
  IF NOT v_season_exists THEN
    RETURN json_build_object('success', false, 'error', 'Season not found or not active');
  END IF;

  -- Check if draft already exists for this season
  IF EXISTS(
    SELECT 1 FROM drafts 
    WHERE season_id = p_season_id 
    AND status NOT IN ('cancelled', 'completed')
  ) THEN
    RETURN json_build_object('success', false, 'error', 'Draft already exists for this season');
  END IF;

  -- Check sufficient active players
  SELECT COUNT(*) INTO v_active_players_count
  FROM players
  WHERE is_active = true;
  
  v_required_players := p_team_count * 6;
  
  IF v_active_players_count < v_required_players THEN
    RETURN json_build_object(
      'success', false, 
      'error', 'Insufficient active players: need ' || v_required_players || ', have ' || v_active_players_count
    );
  END IF;

  -- Create draft record in scheduled state
  INSERT INTO drafts (
    season_id,
    team_count,
    status,
    current_round,
    current_pick_index,
    snake_direction,
    draft_date
  ) VALUES (
    p_season_id,
    p_team_count,
    'scheduled',
    1,
    0,
    'forward',
    p_draft_date
  ) RETURNING id INTO v_draft_id;

  -- Return success
  v_result := json_build_object(
    'success', true,
    'draft_id', v_draft_id,
    'message', 'Draft scheduled successfully'
  );
  
  RETURN v_result;
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant necessary permissions
GRANT EXECUTE ON FUNCTION public.schedule_draft TO authenticated;
