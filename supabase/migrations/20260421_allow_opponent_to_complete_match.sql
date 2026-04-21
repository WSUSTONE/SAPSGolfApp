-- Allow the opponent_id to call update_player_match_totals.
--
-- Previously only the row's player_id (or an admin) could complete a match.
-- When the logged-in user is the opponent on the DB row they received
-- 'Unauthorized' and the match could not be completed from the mobile app.
-- Both players are equally parties to the match, so either should be able
-- to confirm and complete it.

CREATE OR REPLACE FUNCTION public.update_player_match_totals(
  p_player_match_id       uuid,
  p_gross_score           integer,
  p_net_score             integer,
  p_opponent_gross_score  integer,
  p_opponent_net_score    integer,
  p_points                numeric,
  p_opponent_points       numeric,
  p_player_absent         boolean DEFAULT false,
  p_opponent_absent       boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_caller_player_id uuid;
  v_row_player_id    uuid;
  v_row_opponent_id  uuid;
  v_match_id         uuid;
  v_is_admin         boolean := false;
BEGIN
  -- Resolve calling auth user → player_id
  SELECT player_id INTO v_caller_player_id
  FROM public.player_auth_mappings
  WHERE auth_user_id = auth.uid()
  LIMIT 1;

  -- Check admin status
  IF v_caller_player_id IS NOT NULL THEN
    SELECT public.is_admin(v_caller_player_id) INTO v_is_admin;
  END IF;

  -- Fetch the row's player_id, opponent_id, and match_id
  SELECT player_id, opponent_id, match_id
  INTO v_row_player_id, v_row_opponent_id, v_match_id
  FROM public.player_matches
  WHERE id = p_player_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'player_match not found');
  END IF;

  -- Non-admins must be either the player or the opponent on this row.
  -- Also prevent non-admins from marking the other side as absent.
  IF NOT v_is_admin THEN
    IF v_caller_player_id IS NULL
       OR (v_caller_player_id <> v_row_player_id
           AND v_caller_player_id <> v_row_opponent_id) THEN
      RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
    END IF;
    -- Strip opponent_absent — non-admin cannot flag their opponent as absent
    p_opponent_absent := false;
  END IF;

  -- Update the player_matches row
  UPDATE public.player_matches
  SET
    gross_score           = p_gross_score,
    net_score             = p_net_score,
    opponent_gross_score  = p_opponent_gross_score,
    opponent_net_score    = p_opponent_net_score,
    points                = p_points,
    opponent_points       = p_opponent_points,
    player_absent         = p_player_absent,
    opponent_absent       = p_opponent_absent,
    status                = 'completed',
    updated_at            = now()
  WHERE id = p_player_match_id;

  -- Propagate completed status to parent match if all siblings are done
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

GRANT EXECUTE ON FUNCTION public.update_player_match_totals(uuid, integer, integer, integer, integer, numeric, numeric, boolean, boolean) TO authenticated;
