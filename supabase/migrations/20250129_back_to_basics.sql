-- Back to basics - just create the draft record
-- Remove all complex logic and focus on the core issue

DROP FUNCTION IF EXISTS public.schedule_draft(UUID, INTEGER, TIMESTAMPTZ);

CREATE OR REPLACE FUNCTION public.schedule_draft(
  p_season_id UUID,
  p_team_count INTEGER,
  p_draft_date TIMESTAMPTZ
)
RETURNS JSON AS $$
DECLARE
  v_draft_id UUID;
BEGIN
  RAISE LOG '🚀 Back to basics - schedule_draft called: season_id=%, team_count=%, draft_date=%', p_season_id, p_team_count, p_draft_date;
  
  -- Just create a basic draft record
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
  
  RAISE LOG '✅ Basic draft created: id=%', v_draft_id;
  
  -- Return success
  RETURN json_build_object(
    'success', true,
    'draft_id', v_draft_id,
    'message', 'Draft scheduled (basic version)'
  );
EXCEPTION WHEN OTHERS THEN
  RAISE LOG '💥 ERROR in basic schedule_draft: %', SQLERRM;
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.schedule_draft TO authenticated;
