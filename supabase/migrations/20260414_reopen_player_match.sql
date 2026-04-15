-- =============================================================================
-- RPC: reopen_player_match
-- Resets a completed player_matches row back to in_progress so scores can be
-- corrected. Admin-only: non-admins receive an error response.
-- Also resets the parent match status to in_progress so the match banner
-- reflects the reopened state.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.reopen_player_match(
  p_player_match_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_player_id uuid;
  v_is_admin         boolean := false;
  v_match_id         uuid;
BEGIN
  -- Resolve calling auth user → player_id
  SELECT player_id INTO v_caller_player_id
  FROM player_auth_mappings
  WHERE auth_user_id = auth.uid()
  LIMIT 1;

  -- Only admins may reopen matches
  IF v_caller_player_id IS NOT NULL THEN
    SELECT is_admin(v_caller_player_id) INTO v_is_admin;
  END IF;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: admin only');
  END IF;

  -- Fetch parent match id
  SELECT match_id INTO v_match_id
  FROM player_matches
  WHERE id = p_player_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'player_match not found');
  END IF;

  -- Reset the player_match row to in_progress
  UPDATE player_matches
  SET
    status     = 'in_progress',
    updated_at = now()
  WHERE id = p_player_match_id;

  -- Reset the parent match status so it no longer shows as completed
  UPDATE matches
  SET
    status     = 'in_progress',
    updated_at = now()
  WHERE id = v_match_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.reopen_player_match(uuid) TO authenticated, anon;

COMMENT ON FUNCTION public.reopen_player_match IS
  'Admin-only: resets a completed player_matches row (and its parent match) back '
  'to in_progress so scores and totals can be corrected.';
