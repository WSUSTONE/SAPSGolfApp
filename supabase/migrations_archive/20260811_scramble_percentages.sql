-- =============================================================================
-- Add scramble_percentages to tournament_individual_configs.
--
-- Allows admins to override the default USGA scramble handicap percentages
-- (e.g. 25/20/15/10 for a 4-person scramble) with custom values per tournament.
-- Stored as a jsonb array of decimals ordered lowest-index to highest-index,
-- e.g. [0.25, 0.20, 0.15, 0.10]. NULL falls back to getScramblePercentages()
-- defaults in packages/core.
-- =============================================================================

ALTER TABLE public.tournament_individual_configs
  ADD COLUMN IF NOT EXISTS scramble_percentages jsonb;

-- =============================================================================
-- Replace upsert_tournament_individual_config to include scramble_percentages.
-- Drop the previous overload first.
-- =============================================================================
DROP FUNCTION IF EXISTS public.upsert_tournament_individual_config(uuid, integer, numeric, text, text, text, text, integer);

CREATE OR REPLACE FUNCTION public.upsert_tournament_individual_config(
  p_tournament_id               uuid,
  p_tee_time_interval_minutes   integer  DEFAULT NULL,
  p_cut_line                    numeric  DEFAULT NULL,
  p_handicap_adjustment_rule    text     DEFAULT NULL,
  p_notes                       text     DEFAULT NULL,
  p_hole_count                  text     DEFAULT NULL,
  p_nine_hole_selection         text     DEFAULT NULL,
  p_max_handicap                integer  DEFAULT NULL,
  p_scramble_percentages        jsonb    DEFAULT NULL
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
    max_handicap,
    scramble_percentages
  ) VALUES (
    p_tournament_id,
    p_tee_time_interval_minutes,
    p_cut_line,
    p_handicap_adjustment_rule,
    p_notes,
    p_hole_count,
    p_nine_hole_selection,
    p_max_handicap,
    p_scramble_percentages
  )
  ON CONFLICT (tournament_id) DO UPDATE
    SET tee_time_interval_minutes = EXCLUDED.tee_time_interval_minutes,
        cut_line                  = EXCLUDED.cut_line,
        handicap_adjustment_rule  = EXCLUDED.handicap_adjustment_rule,
        notes                     = EXCLUDED.notes,
        hole_count                = EXCLUDED.hole_count,
        nine_hole_selection       = EXCLUDED.nine_hole_selection,
        max_handicap              = EXCLUDED.max_handicap,
        scramble_percentages      = EXCLUDED.scramble_percentages,
        updated_at                = now();

  RETURN QUERY
    SELECT * FROM public.tournament_individual_configs
     WHERE tournament_id = p_tournament_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_tournament_individual_config(uuid, integer, numeric, text, text, text, text, integer, jsonb) TO authenticated;
