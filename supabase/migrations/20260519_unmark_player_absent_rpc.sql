-- unmark_player_absent RPC
-- Reverses an absence marking, resetting points and flags.

CREATE OR REPLACE FUNCTION public.unmark_player_absent(
  p_player_match_id uuid,
  p_is_opponent     boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_player_id uuid;
  v_is_admin         boolean := false;
BEGIN
  -- Only admins can unmark absence
  SELECT player_id INTO v_caller_player_id
  FROM public.player_auth_mappings
  WHERE auth_user_id = auth.uid()
  LIMIT 1;

  IF v_caller_player_id IS NOT NULL THEN
    SELECT public.is_admin(v_caller_player_id) INTO v_is_admin;
  END IF;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: only admins can unmark absence');
  END IF;

  IF p_is_opponent THEN
    -- Undo opponent absent: reset both sides
    UPDATE public.player_matches
    SET
      opponent_absent = false,
      points          = 0,
      opponent_points = 0,
      updated_at      = now()
    WHERE id = p_player_match_id;
  ELSE
    -- Undo player absent: reset both sides
    UPDATE public.player_matches
    SET
      player_absent   = false,
      points          = 0,
      opponent_points = 0,
      updated_at      = now()
    WHERE id = p_player_match_id;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.unmark_player_absent(uuid, boolean) TO authenticated;
