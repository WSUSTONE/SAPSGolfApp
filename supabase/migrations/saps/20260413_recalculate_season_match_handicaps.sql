-- =============================================================================
-- RPC: recalculate match handicaps for all non-completed matches in a season
--
-- recalculate_player_match_handicaps works per-match. This wrapper iterates
-- every non-completed match in the season so admins can trigger a full
-- recalc from the UI after changing player indexes or tee preferences.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.recalculate_season_match_handicaps(
  p_season_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec             record;
  v_matches_total integer := 0;
  v_rows_total    integer := 0;
  v_result        jsonb;
BEGIN
  FOR rec IN
    SELECT m.id
    FROM public.matches m
    WHERE m.season_id = p_season_id
      AND m.status NOT IN ('completed')
  LOOP
    v_result := public.recalculate_player_match_handicaps(rec.id);
    v_rows_total    := v_rows_total    + COALESCE((v_result->>'rows_updated')::int, 0);
    v_matches_total := v_matches_total + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'matches_processed', v_matches_total,
    'rows_updated',      v_rows_total
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.recalculate_season_match_handicaps(uuid) TO authenticated;
