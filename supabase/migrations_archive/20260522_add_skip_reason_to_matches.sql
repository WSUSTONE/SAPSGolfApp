-- =============================================================================
-- Add skip_reason to matches for marking weeks as Holiday/Weather/etc
-- =============================================================================

-- Add skip_reason column to matches table
ALTER TABLE public.matches 
ADD COLUMN IF NOT EXISTS skip_reason text;

COMMENT ON COLUMN public.matches.skip_reason IS 
'Reason for skipping this week (e.g., Holiday, Weather, Course Closed). When set, match is effectively skipped but week numbering is preserved.';

-- Create RPC to update skip reason for all matches in a week
CREATE OR REPLACE FUNCTION public.admin_set_week_skip_reason(
  p_season_id uuid,
  p_week_number integer,
  p_skip_reason text  -- NULL to clear
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_updated_count integer;
BEGIN
  -- Set skip_reason and update status:
  -- - When marking as skipped: status -> 'cancelled' (only if not already completed/in_progress)
  -- - When clearing skip: status -> 'scheduled' (only if currently 'cancelled')
  UPDATE public.matches
  SET skip_reason = p_skip_reason,
      status = CASE
        WHEN p_skip_reason IS NOT NULL AND status NOT IN ('completed', 'in_progress') THEN 'cancelled'
        WHEN p_skip_reason IS NULL AND status = 'cancelled' THEN 'scheduled'
        ELSE status
      END,
      updated_at = now()
  WHERE season_id = p_season_id
    AND week_number = p_week_number;
  
  GET DIAGNOSTICS v_updated_count = ROW_COUNT;

  RETURN jsonb_build_object(
    'success', true,
    'week_number', p_week_number,
    'updated_matches', v_updated_count,
    'skip_reason', p_skip_reason,
    'message', CASE 
      WHEN p_skip_reason IS NULL THEN format('Cleared skip reason for week %s (%s matches)', p_week_number, v_updated_count)
      ELSE format('Set skip reason "%s" for week %s (%s matches)', p_skip_reason, p_week_number, v_updated_count)
    END
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object(
    'success', false,
    'error', SQLERRM,
    'week_number', p_week_number
  );
END;
$$;

-- Grant execute
GRANT EXECUTE ON FUNCTION public.admin_set_week_skip_reason(uuid, integer, text) TO authenticated;

-- Update team_leaderboard_view to exclude skipped weeks from calculations
-- (We need to drop and recreate the view to add the filter)

-- First, create a helper view that excludes skipped matches
CREATE OR REPLACE VIEW public.active_matches_only AS
SELECT *
FROM public.matches
WHERE skip_reason IS NULL;

COMMENT ON VIEW public.active_matches_only IS 
'Excludes matches that have been skipped (holiday/weather/etc)';

-- Note: The team_leaderboard_view already references matches directly.
-- We'll update it to filter out skipped matches in a separate migration if needed.
-- For now, the UI can filter display, but points calculation should probably
-- still count skipped weeks as 0 matches played for teams.
