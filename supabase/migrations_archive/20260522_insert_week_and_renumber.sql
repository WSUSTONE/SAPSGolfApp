-- =============================================================================
-- Insert a week gap and renumber subsequent weeks up to make room.
-- No matches are created — the week appears empty in the schedule.
-- Use the Skip dropdown to mark it as Holiday/Weather, or use the
-- existing schedule generation to add real matches later.
--   1. Increments week_number for all weeks >= target (7→8, 8→9, etc.)
--   2. Adjusts split_week_number if needed
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_insert_and_renumber_week(
  p_season_id uuid,
  p_week_number integer,   -- the week number to insert/free up
  p_week_date date DEFAULT NULL,  -- unused, kept for backward compat
  p_course_id uuid DEFAULT NULL   -- unused, kept for backward compat
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_season_split_week integer;
  v_new_split_week integer;
  v_renumbered_count integer;
BEGIN
  -- Get current season split week
  SELECT split_week_number INTO v_season_split_week
  FROM public.seasons
  WHERE id = p_season_id;

  -- Step 1: Renumber existing weeks UP to make room
  UPDATE public.matches
  SET week_number = week_number + 1,
      updated_at = now()
  WHERE season_id = p_season_id
    AND week_number >= p_week_number;
  
  GET DIAGNOSTICS v_renumbered_count = ROW_COUNT;

  -- Step 2: Adjust split_week_number if affected
  IF v_season_split_week IS NOT NULL AND v_season_split_week >= p_week_number THEN
    v_new_split_week := v_season_split_week + 1;
    UPDATE public.seasons
    SET split_week_number = v_new_split_week,
        updated_at = now()
    WHERE id = p_season_id;
  ELSE
    v_new_split_week := v_season_split_week;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'inserted_week', p_week_number,
    'renumbered_matches', v_renumbered_count,
    'created_matches', 0,
    'old_split_week', v_season_split_week,
    'new_split_week', v_new_split_week,
    'message', format('Inserted empty week %s. Renumbered %s matches. Split week: %s → %s.',
      p_week_number, v_renumbered_count,
      COALESCE(v_season_split_week::text, 'none'),
      COALESCE(v_new_split_week::text, 'none'))
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object(
    'success', false,
    'error', SQLERRM,
    'inserted_week', p_week_number
  );
END;
$$;

-- Grant execute
GRANT EXECUTE ON FUNCTION public.admin_insert_and_renumber_week(uuid, integer, date, uuid) TO authenticated;

COMMENT ON FUNCTION public.admin_insert_and_renumber_week(uuid, integer, date, uuid) IS 
'Inserts an empty week gap into the schedule by renumbering subsequent weeks up. No matches are created. Use the Skip dropdown to mark it as Holiday/Weather.';
