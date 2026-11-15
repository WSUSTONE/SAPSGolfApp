-- -----------------------------------------------------------------------
-- mark_both_absent
-- Allows an admin to mark both players as absent for a match.
-- Both players receive 0 points.
--
-- Authorization:
--   • Admin (player_id exists in admins table) → allowed
--   • Anyone else → rejected (only admins can mark both absent)
--
-- Effect:
--   • Sets player_absent = true AND opponent_absent = true
--   • Awards 0 points to both players
--   • Marks the match as completed
-- -----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION mark_both_absent(
  p_player_match_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_caller_player_id uuid;
  v_match_id         uuid;
  v_is_admin         boolean := false;
BEGIN
  -- Resolve calling auth user → player_id
  SELECT player_id INTO v_caller_player_id
  FROM player_auth_mappings
  WHERE auth_user_id = auth.uid()
  LIMIT 1;

  -- Check admin status
  IF v_caller_player_id IS NOT NULL THEN
    SELECT is_admin(v_caller_player_id) INTO v_is_admin;
  END IF;

  -- Only admins can mark both absent
  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: only admins can mark both players as absent');
  END IF;

  -- Fetch match_id
  SELECT match_id INTO v_match_id
  FROM player_matches
  WHERE id = p_player_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'player_match not found');
  END IF;

  -- Apply both absent flags and lock in 0 points for both
  UPDATE player_matches
  SET
    player_absent   = true,
    opponent_absent = true,
    points          = 0,
    opponent_points = 0,
    status          = 'completed',
    updated_at      = now()
  WHERE id = p_player_match_id;

  -- Propagate completed status to parent match if all siblings are done
  UPDATE matches
  SET status = 'completed', updated_at = now()
  WHERE id = v_match_id
    AND NOT EXISTS (
      SELECT 1 FROM player_matches
      WHERE match_id = v_match_id
        AND (status IS NULL OR status <> 'completed')
    );

  RETURN jsonb_build_object('success', true);
END;
$$;
