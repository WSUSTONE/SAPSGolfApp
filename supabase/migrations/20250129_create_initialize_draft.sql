-- Create the missing initialize_draft function
-- This is called when admin clicks "Start Draft Now" button

CREATE OR REPLACE FUNCTION public.initialize_draft(
  p_season_id UUID,
  p_team_count INTEGER
)
RETURNS JSON AS $$
DECLARE
  v_draft_id UUID;
  v_draft_status TEXT;
  v_result JSON;
BEGIN
  -- Debug logging
  RAISE LOG '🚀 initialize_draft called: season_id=%, team_count=%', p_season_id, p_team_count;
  
  -- Find the draft for this season
  SELECT id, status INTO v_draft_id, v_draft_status
  FROM drafts
  WHERE season_id = p_season_id
  AND status NOT IN ('cancelled', 'completed')
  LIMIT 1;
  
  -- Check if draft exists
  IF v_draft_id IS NULL THEN
    RAISE LOG '❌ No draft found for season: %', p_season_id;
    RETURN json_build_object('success', false, 'error', 'No draft found for this season');
  END IF;
  
  RAISE LOG '✅ Found draft: id=%, status=%', v_draft_id, v_draft_status;
  
  -- Check if draft is already in progress
  IF v_draft_status = 'in_progress' THEN
    RAISE LOG '❌ Draft already in progress: %', v_draft_id;
    RETURN json_build_object('success', false, 'error', 'Draft is already in progress');
  END IF;
  
  -- Check if draft is completed
  IF v_draft_status = 'completed' THEN
    RAISE LOG '❌ Draft already completed: %', v_draft_id;
    RETURN json_build_object('success', false, 'error', 'Draft is already completed');
  END IF;
  
  -- Update draft status to in_progress
  UPDATE drafts
  SET status = 'in_progress',
      updated_at = NOW()
  WHERE id = v_draft_id;
  
  RAISE LOG '✅ Draft status updated to in_progress: %', v_draft_id;
  
  -- Return success
  v_result := json_build_object(
    'success', true,
    'draft_id', v_draft_id,
    'message', 'Draft started successfully'
  );
  
  RAISE LOG '🎉 Draft started successfully: draft_id=%', v_draft_id;
  RETURN v_result;
EXCEPTION WHEN OTHERS THEN
  RAISE LOG '💥 ERROR in initialize_draft: %', SQLERRM;
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.initialize_draft TO authenticated;
