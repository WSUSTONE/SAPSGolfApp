-- =============================================================================
-- Admin schedule management RPCs
--
-- Adds SECURITY DEFINER RPCs used by admin schedule UI actions:
-- - clear schedule for season
-- - clear matches for a specific week
-- - update course for all matches in a week
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_delete_matches_by_ids(
  p_match_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_count integer;
  v_deleted_matches integer := 0;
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

  IF p_match_ids IS NULL OR COALESCE(array_length(p_match_ids, 1), 0) = 0 THEN
    RETURN jsonb_build_object('success', true, 'deleted_matches', 0);
  END IF;

  BEGIN
    DELETE FROM public.scores
     WHERE match_id = ANY(p_match_ids);
  EXCEPTION WHEN undefined_table OR undefined_column THEN
    NULL;
  END;

  IF to_regclass('public.match_edit_history') IS NOT NULL THEN
    DELETE FROM public.match_edit_history
     WHERE match_id = ANY(p_match_ids);
  END IF;

  IF to_regclass('public.match_edit_log') IS NOT NULL THEN
    DELETE FROM public.match_edit_log
     WHERE match_id = ANY(p_match_ids);
  END IF;

  IF to_regclass('public.calendar_events') IS NOT NULL THEN
    DELETE FROM public.calendar_events
     WHERE match_id = ANY(p_match_ids);
  END IF;

  DELETE FROM public.player_matches
   WHERE match_id = ANY(p_match_ids);

  DELETE FROM public.matches
   WHERE id = ANY(p_match_ids);

  GET DIAGNOSTICS v_deleted_matches = ROW_COUNT;

  RETURN jsonb_build_object(
    'success', true,
    'deleted_matches', v_deleted_matches
  );
EXCEPTION WHEN others THEN
  RETURN jsonb_build_object(
    'success', false,
    'error', SQLERRM
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_matches_for_season(
  p_season_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_match_ids uuid[];
BEGIN
  SELECT COALESCE(array_agg(id), ARRAY[]::uuid[])
    INTO v_match_ids
    FROM public.matches
   WHERE season_id = p_season_id;

  RETURN public.admin_delete_matches_by_ids(v_match_ids);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_matches_for_week(
  p_season_id uuid,
  p_week_number integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_match_ids uuid[];
BEGIN
  SELECT COALESCE(array_agg(id), ARRAY[]::uuid[])
    INTO v_match_ids
    FROM public.matches
   WHERE season_id = p_season_id
     AND week_number = p_week_number;

  RETURN public.admin_delete_matches_by_ids(v_match_ids);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_week_course(
  p_season_id uuid,
  p_week_number integer,
  p_course_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_is_mapped boolean;
  v_updated integer;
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

  SELECT EXISTS (
    SELECT 1
      FROM public.season_tee_mappings stm
     WHERE stm.season_id = p_season_id
       AND stm.course_id = p_course_id
  ) INTO v_is_mapped;

  IF NOT COALESCE(v_is_mapped, false) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Selected course is not mapped to this season'
    );
  END IF;

  UPDATE public.matches
     SET course_id = p_course_id,
         updated_at = now()
   WHERE season_id = p_season_id
     AND week_number = p_week_number;

  GET DIAGNOSTICS v_updated = ROW_COUNT;

  RETURN jsonb_build_object(
    'success', true,
    'updated_matches', v_updated
  );
EXCEPTION WHEN others THEN
  RETURN jsonb_build_object(
    'success', false,
    'error', SQLERRM
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_delete_matches_for_season(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_matches_for_week(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_week_course(uuid, integer, uuid) TO authenticated;
