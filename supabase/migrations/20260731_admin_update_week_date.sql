-- =============================================================================
-- admin_update_week_date: set the date for every match in a given week of a
-- season. Changes ONLY matches.date — nothing else (not course, tee times,
-- status, handicaps). Mirrors admin_update_week_course, which had no date twin.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_update_week_date(
  p_season_id   uuid,
  p_week_number integer,
  p_new_date    date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_updated  integer;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized');
  END IF;

  IF p_new_date IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'A date is required');
  END IF;

  UPDATE public.matches
     SET date       = p_new_date,
         updated_at = now()
   WHERE season_id   = p_season_id
     AND week_number = p_week_number;

  GET DIAGNOSTICS v_updated = ROW_COUNT;

  RETURN jsonb_build_object('success', true, 'updated_matches', v_updated, 'date', p_new_date);
EXCEPTION WHEN others THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_week_date(uuid, integer, date) TO authenticated;
