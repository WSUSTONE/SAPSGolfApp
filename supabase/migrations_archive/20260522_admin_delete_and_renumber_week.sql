-- =============================================================================
-- Admin: Delete week and renumber subsequent weeks to maintain continuous numbering
-- 
-- When a week is deleted (e.g., week 7 for a holiday), this function:
--   1. Deletes all matches for the specified week
--   2. Decrements week_number for all subsequent weeks (8 becomes 7, 9 becomes 8, etc.)
--   3. Updates split_week_number on the season if it was affected
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_delete_and_renumber_week(
  p_season_id uuid,
  p_week_number integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_max_week integer;
  v_season_split_week integer;
  v_new_split_week integer;
  v_deleted_count integer;
  v_renumbered_count integer;
BEGIN
  -- Get current season config
  SELECT split_week_number INTO v_season_split_week
  FROM public.seasons
  WHERE id = p_season_id;

  -- Get max week number for this season
  SELECT COALESCE(MAX(week_number), 0) INTO v_max_week
  FROM public.matches
  WHERE season_id = p_season_id;

  -- Step 1: Delete all matches for the specified week
  DELETE FROM public.matches
  WHERE season_id = p_season_id
    AND week_number = p_week_number;
  
  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

  -- Step 2: Renumber subsequent weeks (decrement by 1)
  UPDATE public.matches
  SET week_number = week_number - 1,
      updated_at = now()
  WHERE season_id = p_season_id
    AND week_number > p_week_number;
  
  GET DIAGNOSTICS v_renumbered_count = ROW_COUNT;

  -- Step 3: Update split_week_number if it was affected
  IF v_season_split_week IS NOT NULL THEN
    -- If split_week was the deleted week, move it to the new week 7 (which was week 8)
    IF v_season_split_week = p_week_number THEN
      v_new_split_week := p_week_number; -- Keep same number (now points to what was week 8)
    -- If split_week was after the deleted week, decrement it
    ELSIF v_season_split_week > p_week_number THEN
      v_new_split_week := v_season_split_week - 1;
    ELSE
      v_new_split_week := v_season_split_week;
    END IF;

    -- Update the season's split_week_number
    UPDATE public.seasons
    SET split_week_number = v_new_split_week,
        updated_at = now()
    WHERE id = p_season_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'deleted_week', p_week_number,
    'deleted_matches', v_deleted_count,
    'renumbered_matches', v_renumbered_count,
    'old_split_week', v_season_split_week,
    'new_split_week', v_new_split_week,
    'message', format('Deleted week %s and renumbered %s matches. Split week adjusted from %s to %s.',
      p_week_number, v_renumbered_count, 
      COALESCE(v_season_split_week::text, 'NULL'),
      COALESCE(v_new_split_week::text, 'NULL'))
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object(
    'success', false,
    'error', SQLERRM,
    'deleted_week', p_week_number
  );
END;
$$;

-- Grant execute to authenticated users
GRANT EXECUTE ON FUNCTION public.admin_delete_and_renumber_week(uuid, integer) TO authenticated;

COMMENT ON FUNCTION public.admin_delete_and_renumber_week(uuid, integer) IS 
'Deletes all matches for a given week and renumbers subsequent weeks to maintain continuous numbering.
Also adjusts split_week_number on the season if affected.';
