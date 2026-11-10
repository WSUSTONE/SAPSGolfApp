-- =============================================================================
-- admin_set_tournament_round_exclude_from_index
--
-- Toggles tournament_rounds.exclude_from_index for a single round. Lets admins
-- opt one round of a tournament out of the handicap-index pool while the rest
-- of the rounds still count (e.g. a casual day-2 round mid-event).
--
-- Returns the new value plus the parent tournament id so the UI can refresh.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_set_tournament_round_exclude_from_index(
  p_round_id uuid,
  p_exclude  boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin      boolean;
  v_tournament_id uuid;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Not authorized');
  END IF;

  UPDATE public.tournament_rounds
     SET exclude_from_index = COALESCE(p_exclude, false),
         updated_at         = now()
   WHERE id = p_round_id
   RETURNING tournament_id INTO v_tournament_id;

  IF v_tournament_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Round not found');
  END IF;

  RETURN jsonb_build_object(
    'success',            true,
    'round_id',           p_round_id,
    'tournament_id',      v_tournament_id,
    'exclude_from_index', COALESCE(p_exclude, false)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_tournament_round_exclude_from_index(uuid, boolean)
  TO authenticated;
