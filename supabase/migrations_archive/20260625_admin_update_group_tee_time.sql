-- =============================================================================
-- admin_update_group_tee_time
--
-- Allows admins to update the tee_time and/or starting_hole of a playing group
-- inline from the tee sheet builder UI.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_update_group_tee_time(
  p_group_id      uuid,
  p_tee_time      time    DEFAULT NULL,
  p_starting_hole integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'message', 'Admin access required');
  END IF;

  UPDATE public.tournament_playing_groups
     SET tee_time      = COALESCE(p_tee_time, tee_time),
         starting_hole = COALESCE(p_starting_hole, starting_hole)
   WHERE id = p_group_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Group not found');
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_group_tee_time(uuid, time, integer) TO authenticated;
