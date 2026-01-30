-- Simplified initialize_draft function - only changes status from scheduled to in_progress
-- This is called when admin clicks "Start Draft" button

-- Drop the existing function
DROP FUNCTION IF EXISTS public.initialize_draft(UUID, INTEGER, TIMESTAMPTZ);

-- Create the simplified initialize_draft function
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
  
  -- If draft is scheduled, check if time has arrived (optional - admin can override)
  IF v_draft_status = 'scheduled' THEN
    DECLARE
      v_scheduled_time TIMESTAMPTZ;
    BEGIN
      SELECT draft_date INTO v_scheduled_time
      FROM drafts
      WHERE id = v_draft_id;
      
      RAISE LOG '⏰ Draft scheduled for: %, current time: %', v_scheduled_time, NOW();
      
      -- Allow admin to start early if they want (comment out time check)
      /*
      IF v_scheduled_time IS NOT NULL AND v_scheduled_time > NOW() THEN
        RAISE LOG '❌ Draft scheduled for future time: %', v_scheduled_time;
        RETURN json_build_object('success', false, 'error', 'Draft is scheduled for future time: ' || v_scheduled_time);
      END IF;
      */
      
      RAISE LOG '✅ Admin starting draft (time restriction bypassed)';
    END;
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

-- Grant necessary permissions
GRANT EXECUTE ON FUNCTION public.initialize_draft TO authenticated;
