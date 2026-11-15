-- =============================================================================
-- Appends a new empty week at the end of the season schedule.
-- Inserts a single cancelled marker row with no teams/course so the week
-- appears in the UI. Use the Skip dropdown to assign a reason (Holiday,
-- Playoff, etc.) or generate real matches later.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_append_week(
  p_season_id   uuid,
  p_week_number integer,
  p_week_date   date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Verify the week doesn't already exist
  IF EXISTS (
    SELECT 1 FROM public.matches
    WHERE season_id = p_season_id
      AND week_number = p_week_number
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Week %s already exists for this season.', p_week_number)
    );
  END IF;

  INSERT INTO public.matches (
    season_id,
    week_number,
    date,
    status,
    skip_reason,
    is_playoff
  ) VALUES (
    p_season_id,
    p_week_number,
    p_week_date,
    'cancelled',
    NULL,
    false
  );

  RETURN jsonb_build_object(
    'success',      true,
    'week_number',  p_week_number,
    'message',      format('Appended empty week %s to the schedule.', p_week_number)
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object(
    'success', false,
    'error',   SQLERRM
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_append_week(uuid, integer, date) TO authenticated;

COMMENT ON FUNCTION public.admin_append_week(uuid, integer, date) IS
'Appends an empty cancelled marker week at the end of a season schedule. Use the Skip dropdown to assign a reason, or generate real matches later.';
