CREATE OR REPLACE FUNCTION public.delete_playing_group(
  p_group_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_player_id uuid;
  v_is_admin         boolean;
  v_is_submitted     boolean;
BEGIN
  SELECT pam.player_id INTO v_caller_player_id
    FROM public.player_auth_mappings pam
   WHERE pam.auth_user_id = auth.uid()
   LIMIT 1;

  SELECT EXISTS (SELECT 1 FROM public.admins WHERE player_id = v_caller_player_id)
    INTO v_is_admin;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'message', 'Admin access required');
  END IF;

  SELECT is_submitted INTO v_is_submitted
    FROM public.tournament_playing_groups
   WHERE id = p_group_id;

  IF v_is_submitted IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Group not found');
  END IF;

  IF v_is_submitted THEN
    RETURN jsonb_build_object('success', false, 'message', 'Cannot delete a submitted group');
  END IF;

  DELETE FROM public.tournament_playing_group_players WHERE group_id = p_group_id;
  DELETE FROM public.tournament_playing_groups WHERE id = p_group_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_playing_group(uuid) TO authenticated;
