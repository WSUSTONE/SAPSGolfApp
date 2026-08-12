-- =============================================================================
-- admin_upsert_tournament_score — lets the admin score-management page write a
-- full per-player tournament score.
--
-- The page previously did a direct INSERT/UPDATE into tournament_scores, which
-- RLS rejects (42501) because writes to that table are meant to go through
-- SECURITY DEFINER RPCs (upsert_b3o4_hole_score, submit_playing_group, …). New
-- rows silently failed while the UI still reported success. This RPC is the
-- admin-gated write path.
--
-- Upsert key: the row id when known, otherwise (round_id, player_id) — updating
-- the existing row (preferring one without a playing_group_id) so admin entry
-- and playing-group entry converge on a single row rather than duplicating.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_upsert_tournament_score(
  p_id            uuid,
  p_tournament_id uuid,
  p_round_id      uuid,
  p_player_id     uuid,
  p_team_id       uuid,
  p_gross_score   integer,
  p_net_score     integer,
  p_hole_scores   jsonb,
  p_dnf           boolean
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_id       uuid;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  -- Update by explicit id when provided.
  IF p_id IS NOT NULL THEN
    UPDATE public.tournament_scores
       SET gross_score = p_gross_score,
           net_score   = p_net_score,
           hole_scores = COALESCE(p_hole_scores, '{}'::jsonb),
           dnf         = COALESCE(p_dnf, false),
           team_id     = COALESCE(p_team_id, team_id),
           updated_at  = now()
     WHERE id = p_id
     RETURNING id INTO v_id;
    IF v_id IS NOT NULL THEN
      RETURN v_id;
    END IF;
  END IF;

  -- Otherwise find an existing row for this player/round (prefer an admin-entered
  -- row without a playing_group_id) and update it, else insert a new one.
  SELECT id INTO v_id
    FROM public.tournament_scores
   WHERE round_id = p_round_id AND player_id = p_player_id
   ORDER BY (playing_group_id IS NULL) DESC, updated_at DESC NULLS LAST
   LIMIT 1;

  IF v_id IS NOT NULL THEN
    UPDATE public.tournament_scores
       SET gross_score = p_gross_score,
           net_score   = p_net_score,
           hole_scores = COALESCE(p_hole_scores, '{}'::jsonb),
           dnf         = COALESCE(p_dnf, false),
           team_id     = COALESCE(p_team_id, team_id),
           updated_at  = now()
     WHERE id = v_id;
    RETURN v_id;
  END IF;

  INSERT INTO public.tournament_scores
    (tournament_id, round_id, player_id, team_id, gross_score, net_score, hole_scores, dnf)
  VALUES
    (p_tournament_id, p_round_id, p_player_id, p_team_id,
     p_gross_score, p_net_score, COALESCE(p_hole_scores, '{}'::jsonb), COALESCE(p_dnf, false))
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_upsert_tournament_score(uuid, uuid, uuid, uuid, uuid, integer, integer, jsonb, boolean) TO authenticated;
