-- =============================================================================
-- Add max_handicap to tournament_individual_configs.
--
-- Admins can set a maximum course handicap allowed for net-scoring tournaments.
-- Applies at score calculation time: handicap = LEAST(index_override, max_handicap).
-- Stored on the individual config (alongside hole_count) so context is clear.
-- =============================================================================

ALTER TABLE public.tournament_individual_configs
  ADD COLUMN IF NOT EXISTS max_handicap integer
    CHECK (max_handicap IS NULL OR max_handicap > 0);

-- =============================================================================
-- Replace upsert_tournament_individual_config to include max_handicap.
-- Drop the previous overload first.
-- =============================================================================
DROP FUNCTION IF EXISTS public.upsert_tournament_individual_config(uuid, integer, numeric, text, text, text, text);

CREATE OR REPLACE FUNCTION public.upsert_tournament_individual_config(
  p_tournament_id               uuid,
  p_tee_time_interval_minutes   integer  DEFAULT NULL,
  p_cut_line                    numeric  DEFAULT NULL,
  p_handicap_adjustment_rule    text     DEFAULT NULL,
  p_notes                       text     DEFAULT NULL,
  p_hole_count                  text     DEFAULT NULL,
  p_nine_hole_selection         text     DEFAULT NULL,
  p_max_handicap                integer  DEFAULT NULL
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
    nine_hole_selection,
    max_handicap
  ) VALUES (
    p_tournament_id,
    p_tee_time_interval_minutes,
    p_cut_line,
    p_handicap_adjustment_rule,
    p_notes,
    p_hole_count,
    p_nine_hole_selection,
    p_max_handicap
  )
  ON CONFLICT (tournament_id) DO UPDATE
    SET tee_time_interval_minutes = EXCLUDED.tee_time_interval_minutes,
        cut_line                  = EXCLUDED.cut_line,
        handicap_adjustment_rule  = EXCLUDED.handicap_adjustment_rule,
        notes                     = EXCLUDED.notes,
        hole_count                = EXCLUDED.hole_count,
        nine_hole_selection       = EXCLUDED.nine_hole_selection,
        max_handicap              = EXCLUDED.max_handicap,
        updated_at                = now();

  RETURN QUERY
    SELECT * FROM public.tournament_individual_configs
     WHERE tournament_id = p_tournament_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_tournament_individual_config(uuid, integer, numeric, text, text, text, text, integer) TO authenticated;
