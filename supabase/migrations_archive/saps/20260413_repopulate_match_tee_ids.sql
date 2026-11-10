-- =============================================================================
-- Repopulate player_tee_id / opponent_tee_id for all non-completed matches
--
-- When season_tee_mappings is corrected (e.g. swapping women's tees for men's)
-- existing player_matches rows still carry the old tee IDs because
-- recalculate_player_match_handicaps reuses whatever tee_id is stored.
--
-- This function re-resolves the tee for every player and opponent in every
-- non-completed match by calling get_player_tee_for_match, then recalculates
-- handicaps so the tee sheet reflects the corrected tees immediately.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.repopulate_season_match_tees(
  p_season_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec              record;
  v_new_player_tee uuid;
  v_new_opp_tee    uuid;
  v_rows           integer := 0;
  v_matches        integer := 0;
  v_match_ids      uuid[]  := '{}';
BEGIN
  FOR rec IN
    SELECT
      pm.id,
      pm.player_id,
      pm.opponent_id,
      pm.position,
      m.id         AS match_id,
      m.course_id,
      m.season_id
    FROM public.player_matches pm
    JOIN public.matches m ON m.id = pm.match_id
    WHERE m.season_id = p_season_id
      AND m.status NOT IN ('completed')
  LOOP
    -- Re-resolve player tee
    v_new_player_tee := public.get_player_tee_for_match(
      rec.player_id, rec.season_id, rec.course_id, rec.position
    );

    -- Re-resolve opponent tee
    v_new_opp_tee := NULL;
    IF rec.opponent_id IS NOT NULL THEN
      v_new_opp_tee := public.get_player_tee_for_match(
        rec.opponent_id, rec.season_id, rec.course_id, rec.position
      );
    END IF;

    UPDATE public.player_matches
       SET player_tee_id   = v_new_player_tee,
           opponent_tee_id = v_new_opp_tee,
           updated_at      = now()
     WHERE id = rec.id;

    v_rows       := v_rows + 1;
    v_match_ids  := array_append(v_match_ids, rec.match_id);
  END LOOP;

  -- Recalculate handicaps for every affected match
  FOR rec IN
    SELECT DISTINCT unnest(v_match_ids) AS match_id
  LOOP
    PERFORM public.recalculate_player_match_handicaps(rec.match_id);
    v_matches := v_matches + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'player_match_rows_updated', v_rows,
    'matches_recalculated',      v_matches
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.repopulate_season_match_tees(uuid) TO authenticated;
