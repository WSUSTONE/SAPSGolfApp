-- =============================================================================
-- admin_move_team_between_groups
--
-- Moves all players belonging to a given team from one playing group to another.
-- If p_to_group_id is NULL, players are simply removed from p_from_group_id
-- (unassigns them back to the pool).
-- Neither group may be submitted.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_move_team_between_groups(
  p_team_id      uuid,
  p_from_group_id uuid,
  p_to_group_id   uuid  DEFAULT NULL,
  p_round_id      uuid  DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin       boolean;
  v_from_submitted boolean;
  v_to_submitted   boolean;
  v_players_moved  integer := 0;
  v_player_id      uuid;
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

  -- Guard: source group must not be submitted
  SELECT is_submitted INTO v_from_submitted
    FROM public.tournament_playing_groups WHERE id = p_from_group_id;

  IF v_from_submitted IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Source group not found');
  END IF;

  IF v_from_submitted THEN
    RETURN jsonb_build_object('success', false, 'message', 'Source group is already submitted');
  END IF;

  -- Guard: destination group must not be submitted (if provided)
  IF p_to_group_id IS NOT NULL THEN
    SELECT is_submitted INTO v_to_submitted
      FROM public.tournament_playing_groups WHERE id = p_to_group_id;

    IF v_to_submitted IS NULL THEN
      RETURN jsonb_build_object('success', false, 'message', 'Destination group not found');
    END IF;

    IF v_to_submitted THEN
      RETURN jsonb_build_object('success', false, 'message', 'Destination group is already submitted');
    END IF;
  END IF;

  -- Move each player from source → destination
  FOR v_player_id IN
    SELECT player_id
      FROM public.tournament_playing_group_players
     WHERE group_id = p_from_group_id
       AND team_id  = p_team_id
  LOOP
    -- Remove from source
    DELETE FROM public.tournament_playing_group_players
     WHERE group_id = p_from_group_id AND player_id = v_player_id;

    -- Insert into destination (if provided)
    IF p_to_group_id IS NOT NULL THEN
      INSERT INTO public.tournament_playing_group_players
        (group_id, player_id, team_id, round_id)
      VALUES (p_to_group_id, v_player_id, p_team_id, p_round_id)
      ON CONFLICT (group_id, player_id) DO NOTHING;
    END IF;

    v_players_moved := v_players_moved + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'success',       true,
    'players_moved', v_players_moved
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_move_team_between_groups(uuid, uuid, uuid, uuid) TO authenticated;
