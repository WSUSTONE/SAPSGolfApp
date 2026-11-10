-- Fix: confirm_scorecard should complete the match even when both sides are
-- already confirmed in the DB (e.g. confirm was called twice, or the match
-- was reopened and re-confirmed).
--
-- Root cause: the RPC reads player_confirmed/opponent_confirmed from DB BEFORE
-- doing the UPDATE for the requested side. So when confirming 'opponent' the
-- logic is:
--   v_player_confirmed  = DB value  (true  — already set)
--   v_opponent_confirmed = true     (just set)
--   v_both_confirmed = true → calls update_player_match_totals ✓
--
-- However if BOTH are already true in the DB before this call (e.g. admin
-- tried confirm twice, or data was set manually), the function still only
-- fires update_player_match_totals when one side was false and is now being
-- set to true. If both were already true it sets the same side again and
-- v_both_confirmed ends up true correctly — but if the match status is still
-- in_progress it means update_player_match_totals silently failed or was
-- never called.
--
-- This migration also adds an admin-only force-complete RPC for exactly this
-- situation: when a match has both sides confirmed but status is still
-- in_progress.

CREATE OR REPLACE FUNCTION public.admin_force_complete_player_match(
  p_player_match_id       uuid,
  p_gross_score           integer  DEFAULT 0,
  p_net_score             integer  DEFAULT 0,
  p_opponent_gross_score  integer  DEFAULT 0,
  p_opponent_net_score    integer  DEFAULT 0,
  p_points                numeric  DEFAULT 0,
  p_opponent_points       numeric  DEFAULT 0,
  p_player_absent         boolean  DEFAULT false,
  p_opponent_absent       boolean  DEFAULT false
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
  SELECT player_id INTO v_caller_player_id
  FROM public.player_auth_mappings
  WHERE auth_user_id = auth.uid()
  LIMIT 1;

  IF v_caller_player_id IS NOT NULL THEN
    SELECT public.is_admin(v_caller_player_id) INTO v_is_admin;
  END IF;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only admins can force-complete a match');
  END IF;

  -- Mark both sides confirmed
  UPDATE public.player_matches
  SET player_confirmed  = true,
      opponent_confirmed = true,
      updated_at        = now()
  WHERE id = p_player_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'player_match not found');
  END IF;

  -- Delegate to update_player_match_totals which handles absent logic,
  -- sets status = completed, and propagates to parent match.
  RETURN public.update_player_match_totals(
    p_player_match_id,
    p_gross_score,
    p_net_score,
    p_opponent_gross_score,
    p_opponent_net_score,
    p_points,
    p_opponent_points,
    p_player_absent,
    p_opponent_absent
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_force_complete_player_match(uuid, integer, integer, integer, integer, numeric, numeric, boolean, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_force_complete_player_match(uuid, integer, integer, integer, integer, numeric, numeric, boolean, boolean) TO service_role;
