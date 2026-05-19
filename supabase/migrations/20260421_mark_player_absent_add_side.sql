-- Extend mark_player_absent to handle both sides of a player_match row.
--
-- Previously only marked the player_id side as absent. Adding p_is_opponent
-- (DEFAULT false) lets admins mark the opponent_id side absent using the same
-- RPC, avoiding the need for a separate mark_opponent_absent function.
--
-- The old 1-parameter overload is dropped first to prevent "could not choose
-- best candidate function" ambiguity in PostgREST.

DROP FUNCTION IF EXISTS public.mark_player_absent(uuid);

CREATE OR REPLACE FUNCTION public.mark_player_absent(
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
  v_row_player_id    uuid;
  v_row_opponent_id  uuid;
  v_match_id         uuid;
  v_is_admin         boolean := false;
BEGIN
  SELECT player_id INTO v_caller_player_id
  FROM public.player_auth_mappings
  WHERE auth_user_id = auth.uid()
  LIMIT 1;

  IF v_caller_player_id IS NOT NULL THEN
    SELECT public.is_admin(v_caller_player_id) INTO v_is_admin;
  END IF;

  SELECT player_id, opponent_id, match_id
  INTO v_row_player_id, v_row_opponent_id, v_match_id
  FROM public.player_matches
  WHERE id = p_player_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'player_match not found');
  END IF;

  -- Non-admins may only mark themselves (the player side) absent
  IF NOT v_is_admin THEN
    IF p_is_opponent THEN
      RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: only admins can mark the opponent as absent');
    END IF;
    IF v_caller_player_id IS NULL OR v_caller_player_id <> v_row_player_id THEN
      RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: only the player themselves or an admin can mark a player as absent');
    END IF;
  END IF;

  IF p_is_opponent THEN
    -- Opponent is absent: player gets 8 pts, match stays open for score entry
    UPDATE public.player_matches
    SET
      opponent_absent = true,
      player_absent   = false,
      points          = 8,
      opponent_points = 0,
      updated_at      = now()
    WHERE id = p_player_match_id;
  ELSE
    -- Player is absent: opponent gets 8 pts, match stays open for score entry
    UPDATE public.player_matches
    SET
      player_absent   = true,
      opponent_absent = false,
      points          = 0,
      opponent_points = 8,
      updated_at      = now()
    WHERE id = p_player_match_id;
  END IF;

  -- Only complete the parent match if both player_matches are now completed.
  -- Since we no longer mark absent matches as completed here, the parent
  -- match will stay in_progress until the present player enters scores.
  UPDATE public.matches
  SET status = 'completed', updated_at = now()
  WHERE id = v_match_id
    AND NOT EXISTS (
      SELECT 1 FROM public.player_matches
      WHERE match_id = v_match_id
        AND (status IS NULL OR status <> 'completed')
    );

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_player_absent(uuid, boolean) TO authenticated;
