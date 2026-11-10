-- =============================================================================
-- reset_tournament_draft: tear a tournament's draft all the way back down so it
-- can be re-run. Deletes the draft (cascading its pool + pick slots) and the
-- teams/roster it created. Admin-only. Requires a draft to exist, which scopes
-- it to draft tournaments (won't nuke a manually-built roster).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.reset_tournament_draft(p_tournament_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.tournament_drafts WHERE tournament_id = p_tournament_id) THEN
    RAISE EXCEPTION 'No draft to reset for this tournament';
  END IF;

  -- Roster first (FKs to tournament_teams), then the draft (cascades its
  -- draft_players + draft_picks), then the teams it built.
  DELETE FROM public.tournament_players WHERE tournament_id = p_tournament_id;
  DELETE FROM public.tournament_drafts  WHERE tournament_id = p_tournament_id;
  DELETE FROM public.tournament_teams   WHERE tournament_id = p_tournament_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.reset_tournament_draft(uuid) TO authenticated;
