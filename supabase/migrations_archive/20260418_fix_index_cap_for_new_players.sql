-- Remove the non-standard ±1.0 per-round movement cap from update_player_index_combined.
--
-- The cap was added to smooth volatility but it is not part of the USGA method.
-- Stability for established players already comes from taking the best 8 of the
-- last 20 differentials.  The cap was also actively harmful for new players whose
-- stored index is -1: their first real score could only move to 0, requiring many
-- rounds before the index converged.
--
-- This migration replaces the function with the cap removed entirely.

CREATE OR REPLACE FUNCTION public.update_player_index_combined(p_player_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_match_index       numeric;
  v_tournament_index  numeric;
  v_season_id         uuid;
  v_match_weight      numeric;
  v_tournament_weight numeric;
  v_combined_raw      numeric;
  v_new_index         numeric;
BEGIN
  -- 1. Match-play index (3× first-year rule applied inside)
  v_match_index := public.compute_player_index_from_gross(p_player_id);

  -- 2. Active season + weights
  SELECT s.id,
         s.handicap_match_weight,
         s.handicap_tournament_weight
    INTO v_season_id,
         v_match_weight,
         v_tournament_weight
    FROM public.seasons s
   WHERE s.is_active = TRUE
   LIMIT 1;

  -- 3. Tournament index for active season
  IF v_season_id IS NOT NULL THEN
    v_tournament_index := public.compute_player_tournament_index(p_player_id, v_season_id);
  END IF;

  -- 4. Combine
  IF v_match_index IS NULL AND v_tournament_index IS NULL THEN
    RETURN NULL;
  ELSIF v_tournament_index IS NULL THEN
    v_combined_raw := v_match_index;
  ELSIF v_match_index IS NULL THEN
    v_combined_raw := v_tournament_index;
  ELSE
    v_combined_raw := ROUND(
      v_match_index      * COALESCE(v_match_weight,      0.660)
    + v_tournament_index * COALESCE(v_tournament_weight, 0.340),
      1
    );
  END IF;

  -- 5. Truncate to one decimal place (no movement cap — best-8-of-20 provides
  --    the USGA-standard smoothing for established players).
  v_new_index := TRUNC(v_combined_raw, 1);

  -- 6. Write
  UPDATE public.players
     SET index      = v_new_index,
         updated_at = NOW()
   WHERE id = p_player_id;

  RETURN v_new_index;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.update_player_index_combined(uuid) TO authenticated;
