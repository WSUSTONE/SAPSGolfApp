-- =============================================================================
-- admin_set_tournament_uses_draft: persist the uses_draft flag through a
-- SECURITY DEFINER RPC instead of a raw client UPDATE.
--
-- The tournament form was writing uses_draft with a direct
-- `from('tournaments').update(...)`, which runs as the authenticated user and
-- is subject to table grants/RLS -- admin writes otherwise go through
-- admin_update_tournament (SECURITY DEFINER), so this lone direct write
-- silently affected 0 rows and the checkbox never stuck. This RPC bypasses
-- that the same way the rest of the admin writes do.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_set_tournament_uses_draft(
  p_tournament_id uuid,
  p_uses_draft    boolean
)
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

  UPDATE public.tournaments
     SET uses_draft = COALESCE(p_uses_draft, false)
   WHERE id = p_tournament_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Tournament not found');
  END IF;

  RETURN jsonb_build_object('success', true, 'uses_draft', COALESCE(p_uses_draft, false));
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_tournament_uses_draft(uuid, boolean) TO authenticated;
