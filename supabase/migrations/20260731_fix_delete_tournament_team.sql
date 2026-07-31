-- =============================================================================
-- Fix delete_tournament_team: the deployed version (created outside migrations)
-- referenced an unqualified "id" that was ambiguous between the tournament_teams
-- column and the function's output, so every delete failed with:
--   42702  column reference "id" is ambiguous
--
-- Recreated here (now tracked): admin-gated, unassigns the team's players first
-- so the FK doesn't block, deletes the team with a QUALIFIED column reference,
-- and returns the deleted id.
-- =============================================================================

DROP FUNCTION IF EXISTS public.delete_tournament_team(uuid);

CREATE OR REPLACE FUNCTION public.delete_tournament_team(p_team_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_deleted  uuid;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  -- Return the team's players to unassigned so the delete isn't blocked.
  UPDATE public.tournament_players
     SET team_id = NULL, updated_at = now()
   WHERE team_id = p_team_id;

  -- Qualified tt.id — this was the ambiguity that broke the original.
  DELETE FROM public.tournament_teams tt
   WHERE tt.id = p_team_id
   RETURNING tt.id INTO v_deleted;

  RETURN v_deleted;
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_tournament_team(uuid) TO authenticated;
