-- =============================================================================
-- Schema additions for 6-person scramble tournament support
-- =============================================================================

-- 1. tournament_rounds: track how many holes are played in a round
ALTER TABLE public.tournament_rounds
  ADD COLUMN IF NOT EXISTS num_holes integer NOT NULL DEFAULT 18
    CHECK (num_holes IN (9, 18));

-- 2. tournaments: flag to exclude a tournament from handicap index calculations
ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS exclude_from_index boolean NOT NULL DEFAULT false;

-- 3. tournament_individual_configs: store hole count / nine-hole side for scramble config
ALTER TABLE public.tournament_individual_configs
  ADD COLUMN IF NOT EXISTS hole_count text
    CHECK (hole_count IN ('9', '18'));

ALTER TABLE public.tournament_individual_configs
  ADD COLUMN IF NOT EXISTS nine_hole_selection text
    CHECK (nine_hole_selection IN ('front', 'back'));

-- =============================================================================
-- RPC: set_tournament_exclude_from_index
-- Lets the admin service flag a tournament after it is created.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.set_tournament_exclude_from_index(
  p_tournament_id uuid,
  p_exclude        boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  UPDATE public.tournaments
     SET exclude_from_index = p_exclude,
         updated_at          = now()
   WHERE id = p_tournament_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_tournament_exclude_from_index(uuid, boolean) TO authenticated;

-- =============================================================================
-- RPC: upsert_tournament_individual_config  (extended with hole_count fields)
-- Replaces the previous version to add the two new optional parameters.
-- =============================================================================
-- Drop all known overloads (parameter types may vary by how the original was created)
DROP FUNCTION IF EXISTS public.upsert_tournament_individual_config(uuid, integer, integer, text, text);
DROP FUNCTION IF EXISTS public.upsert_tournament_individual_config(uuid, integer, numeric, text, text);
DROP FUNCTION IF EXISTS public.upsert_tournament_individual_config(uuid, integer, integer, text, text, text, text);
DROP FUNCTION IF EXISTS public.upsert_tournament_individual_config(uuid, integer, numeric, text, text, text, text);

CREATE OR REPLACE FUNCTION public.upsert_tournament_individual_config(
  p_tournament_id               uuid,
  p_tee_time_interval_minutes   integer  DEFAULT NULL,
  p_cut_line                    numeric  DEFAULT NULL,
  p_handicap_adjustment_rule    text     DEFAULT NULL,
  p_notes                       text     DEFAULT NULL,
  p_hole_count                  text     DEFAULT NULL,
  p_nine_hole_selection         text     DEFAULT NULL
)
RETURNS SETOF public.tournament_individual_configs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.tournament_individual_configs (
    tournament_id,
    tee_time_interval_minutes,
    cut_line,
    handicap_adjustment_rule,
    notes,
    hole_count,
    nine_hole_selection
  ) VALUES (
    p_tournament_id,
    p_tee_time_interval_minutes,
    p_cut_line,
    p_handicap_adjustment_rule,
    p_notes,
    p_hole_count,
    p_nine_hole_selection
  )
  ON CONFLICT (tournament_id) DO UPDATE
    SET tee_time_interval_minutes = EXCLUDED.tee_time_interval_minutes,
        cut_line                  = EXCLUDED.cut_line,
        handicap_adjustment_rule  = EXCLUDED.handicap_adjustment_rule,
        notes                     = EXCLUDED.notes,
        hole_count                = EXCLUDED.hole_count,
        nine_hole_selection       = EXCLUDED.nine_hole_selection,
        updated_at                = now();

  RETURN QUERY
    SELECT * FROM public.tournament_individual_configs
     WHERE tournament_id = p_tournament_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_tournament_individual_config(uuid, integer, numeric, text, text, text, text) TO authenticated;
