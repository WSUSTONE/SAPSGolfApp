-- RPC: upsert_team_score
-- Allows any authenticated user to insert or update their team's tournament score.
-- Runs as SECURITY DEFINER to bypass RLS on tournament_scores.
-- The caller must be a member of the team being scored (enforced below).

CREATE OR REPLACE FUNCTION public.upsert_team_score(
  p_tournament_id uuid,
  p_round_id      uuid,
  p_player_id     uuid,   -- representative player (lowest HCP on team)
  p_team_id       uuid,
  p_gross_score   integer,
  p_net_score     integer,
  p_hole_scores   jsonb,
  p_dnf           boolean DEFAULT false,
  p_score_id      uuid    DEFAULT NULL  -- pass existing id to update
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_auth_player_id uuid;
  v_is_admin       boolean;
  v_score_id       uuid;
BEGIN
  -- Resolve the calling user's player record
  SELECT pam.player_id INTO v_auth_player_id
    FROM public.player_auth_mappings pam
   WHERE pam.auth_user_id = auth.uid()
   LIMIT 1;

  IF v_auth_player_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Player profile not found');
  END IF;

  -- Check if caller is an admin
  SELECT EXISTS (
    SELECT 1 FROM public.admins a WHERE a.player_id = v_auth_player_id
  ) INTO v_is_admin;

  -- Non-admins must belong to the team being scored
  IF NOT v_is_admin THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.tournament_players tp
       WHERE tp.tournament_id = p_tournament_id
         AND tp.player_id     = v_auth_player_id
         AND tp.team_id       = p_team_id
    ) THEN
      RETURN jsonb_build_object('success', false, 'message', 'Not a member of this team');
    END IF;
  END IF;

  -- Find existing summary row (hole_number IS NULL distinguishes summary from per-hole rows)
  IF p_score_id IS NOT NULL THEN
    v_score_id := p_score_id;
  ELSE
    SELECT id INTO v_score_id
      FROM public.tournament_scores
     WHERE round_id  = p_round_id
       AND player_id = p_player_id
       AND hole_scores IS NOT NULL   -- summary rows have this column; per-hole rows do not
     LIMIT 1;
  END IF;

  IF v_score_id IS NOT NULL THEN
    UPDATE public.tournament_scores
       SET gross_score   = p_gross_score,
           net_score     = p_net_score,
           hole_scores   = p_hole_scores,
           dnf           = p_dnf,
           tournament_id = p_tournament_id,
           team_id       = p_team_id
     WHERE id = v_score_id;
  ELSE
    INSERT INTO public.tournament_scores
      (tournament_id, round_id, player_id, team_id, gross_score, net_score, hole_scores, dnf)
    VALUES
      (p_tournament_id, p_round_id, p_player_id, p_team_id, p_gross_score, p_net_score, p_hole_scores, p_dnf)
    RETURNING id INTO v_score_id;
  END IF;

  RETURN jsonb_build_object('success', true, 'id', v_score_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_team_score(uuid, uuid, uuid, uuid, integer, integer, jsonb, boolean, uuid) TO authenticated;
