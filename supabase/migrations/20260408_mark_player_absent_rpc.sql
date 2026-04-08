-- -----------------------------------------------------------------------
-- mark_player_absent
-- Allows a player to self-report their absence for a match, or an admin
-- to do so on their behalf.
--
-- Authorization:
--   • Admin (player_id exists in admins table) → allowed
--   • The player themselves (auth.uid maps to the row's player_id) → allowed
--   • Anyone else → rejected
--
-- Effect:
--   • Sets player_absent = true on the target player_matches row
--   • Awards 8 points to the opponent, 0 to the absent player
--   • Marks the match as completed
-- -----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION mark_player_absent(
  p_player_match_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_caller_player_id uuid;
  v_row_player_id    uuid;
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

  -- Fetch the row's player_id
  SELECT player_id, match_id
  INTO v_row_player_id, v_match_id
  FROM player_matches
  WHERE id = p_player_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'player_match not found');
  END IF;

  -- Authorization: must be an admin OR the player themselves
  IF NOT v_is_admin AND (v_caller_player_id IS NULL OR v_caller_player_id != v_row_player_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: only the player themselves or an admin can mark a player as absent');
  END IF;

  -- Apply the absent flag and lock in the points
  UPDATE player_matches
  SET
    player_absent   = true,
    opponent_absent = false,
    points          = 0,
    opponent_points = 8,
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

-- -----------------------------------------------------------------------
-- update_player_match_totals  (security-hardened replacement)
-- Admin-only callers may set opponent_absent = true.
-- A non-admin caller may only set player_absent on their own row.
-- -----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_player_match_totals(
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

  -- Fetch the row's player_id
  SELECT player_id, match_id
  INTO v_row_player_id, v_match_id
  FROM player_matches
  WHERE id = p_player_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'player_match not found');
  END IF;

  -- Non-admins can only update their own row, and cannot set opponent_absent
  IF NOT v_is_admin THEN
    IF v_caller_player_id IS NULL OR v_caller_player_id != v_row_player_id THEN
      RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
    END IF;
    -- Strip opponent_absent — non-admin cannot flag their opponent as absent
    p_opponent_absent := false;
  END IF;

  -- Update the player_matches row
  UPDATE player_matches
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
