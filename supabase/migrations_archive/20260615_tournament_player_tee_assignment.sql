-- =============================================================================
-- Tournament player tee assignment
-- Adds tee_id support to tournament_players and the update RPC.
-- =============================================================================

-- Ensure tee_id column exists on tournament_players (FK to tees)
ALTER TABLE public.tournament_players
  ADD COLUMN IF NOT EXISTS tee_id uuid REFERENCES public.tees(id) ON DELETE SET NULL;

-- =============================================================================
-- RPC: update_tournament_player_details
-- Updates editable fields on a tournament_players row.
-- Now includes p_tee_id so admins can assign which tee a player plays from.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.update_tournament_player_details(
  p_tournament_player_id  uuid,
  p_tournament_id         uuid,
  p_team_id               uuid     DEFAULT NULL,
  p_index_override        numeric  DEFAULT NULL,
  p_position              integer  DEFAULT NULL,
  p_is_active             boolean  DEFAULT NULL,
  p_tee_id                uuid     DEFAULT NULL
)
RETURNS public.tournament_players
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.tournament_players;
BEGIN
  -- Verify caller is admin
  IF NOT EXISTS (
    SELECT 1 FROM public.admins a
    JOIN public.player_auth_mappings pam ON pam.player_id = a.player_id
    WHERE pam.auth_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  UPDATE public.tournament_players
     SET team_id        = COALESCE(p_team_id,        team_id),
         index_override = p_index_override,
         position       = COALESCE(p_position,       position),
         is_active      = COALESCE(p_is_active,      is_active),
         tee_id         = COALESCE(p_tee_id,         tee_id),
         updated_at     = now()
   WHERE id            = p_tournament_player_id
     AND tournament_id = p_tournament_id
  RETURNING * INTO v_row;

  IF v_row IS NULL THEN
    RAISE EXCEPTION 'Tournament player not found';
  END IF;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_tournament_player_details(uuid, uuid, uuid, numeric, integer, boolean, uuid)
  TO authenticated;

-- =============================================================================
-- RPC: admin_get_tournament_tees
-- Returns tees for a tournament's course with age-override suggestions.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_get_tournament_tees(
  p_tournament_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_course_id uuid;
BEGIN
  SELECT course_id INTO v_course_id
    FROM public.tournaments
   WHERE id = p_tournament_id;

  IF v_course_id IS NULL THEN
    RETURN jsonb_build_array();
  END IF;

  RETURN (
    SELECT jsonb_agg(
      jsonb_build_object(
        'id',        t.id,
        'name',      t.name,
        'slope',     t.slope,
        'rating',    t.rating,
        'par_total', t.par_total
      )
      ORDER BY t.rating DESC
    )
    FROM public.tees t
    WHERE t.course_id = v_course_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_tournament_tees(uuid) TO authenticated;

-- =============================================================================
-- tournament_round_tees: which tees are available for a given round
-- Admin selects up to ~3 tees per round (e.g. Blue, White, Gold/Senior).
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.tournament_round_tees (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id   uuid NOT NULL REFERENCES public.tournament_rounds(id) ON DELETE CASCADE,
  tee_id     uuid NOT NULL REFERENCES public.tees(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (round_id, tee_id)
);

ALTER TABLE public.tournament_round_tees ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage round tees"
  ON public.tournament_round_tees
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.admins a
      JOIN public.player_auth_mappings pam ON pam.player_id = a.player_id
      WHERE pam.auth_user_id = auth.uid()
    )
  );

CREATE POLICY "Authenticated read round tees"
  ON public.tournament_round_tees
  FOR SELECT
  USING (auth.role() = 'authenticated');

-- =============================================================================
-- RPC: admin_set_round_tees
-- Replaces the full set of tees for a round (idempotent).
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_set_round_tees(
  p_round_id uuid,
  p_tee_ids  uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.admins a
    JOIN public.player_auth_mappings pam ON pam.player_id = a.player_id
    WHERE pam.auth_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  DELETE FROM public.tournament_round_tees WHERE round_id = p_round_id;

  IF p_tee_ids IS NOT NULL AND array_length(p_tee_ids, 1) > 0 THEN
    INSERT INTO public.tournament_round_tees (round_id, tee_id)
    SELECT p_round_id, unnest(p_tee_ids)
    ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_round_tees(uuid, uuid[]) TO authenticated;

-- =============================================================================
-- RPC: get_round_tees
-- Returns tee details for a given round's selected tees.
-- Used by scorecard and tee sheet to know which tees are in play.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_round_tees(p_round_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'id',        t.id,
        'name',      t.name,
        'slope',     t.slope,
        'rating',    t.rating,
        'par_total', t.par_total
      )
      ORDER BY t.rating DESC
    ), '[]'::jsonb)
    FROM public.tournament_round_tees rt
    JOIN public.tees t ON t.id = rt.tee_id
    WHERE rt.round_id = p_round_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_round_tees(uuid) TO authenticated;

-- =============================================================================
-- RPC: get_round_tees_for_tournament
-- Returns distinct tees assigned across all rounds of a tournament.
-- Used by the Teams page player tee picker.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_round_tees_for_tournament(p_tournament_id uuid)
RETURNS TABLE(id uuid, name text, slope integer, rating numeric, par_total integer)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT ON (t.id)
    t.id, t.name, t.slope, t.rating, t.par_total
  FROM public.tournament_round_tees rt
  JOIN public.tournament_rounds tr ON tr.id = rt.round_id
  JOIN public.tees t ON t.id = rt.tee_id
  WHERE tr.tournament_id = p_tournament_id
  ORDER BY t.id, t.rating DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_round_tees_for_tournament(uuid) TO authenticated;
