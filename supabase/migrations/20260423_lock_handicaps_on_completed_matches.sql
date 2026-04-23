-- =============================================================================
-- Lock player_handicap / opponent_handicap on completed player_matches rows.
--
-- Problem: recalculate_player_match_handicaps was overwriting handicap values
-- on already-completed matches when admins triggered a recalculation. This
-- caused the stored points (calculated at completion time) to diverge from the
-- handicaps shown on the scorecard, producing wrong winners, wrong net scores,
-- and confusing "In" totals.
--
-- Fix: skip any player_matches row whose own status is 'completed', and skip
-- the entire match if the parent matches row is already 'completed'.
-- The snapshot set by start_week is now permanent once a match is done.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.recalculate_player_match_handicaps(
  p_match_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows              integer := 0;
  rec                 record;
  v_player_hcp        numeric;
  v_opponent_hcp      numeric;
  v_player_slope      integer;
  v_opponent_slope    integer;
  v_player_rating     numeric;
  v_opponent_rating   numeric;
  v_player_par        integer;
  v_opponent_par      integer;
  v_player_index      numeric;
  v_opponent_index    numeric;
  v_match_status      text;
BEGIN
  -- Do not touch handicaps for a completed match — the values recorded at
  -- start_week time are the authoritative snapshot used for scoring.
  SELECT status INTO v_match_status
  FROM public.matches
  WHERE id = p_match_id;

  IF v_match_status = 'completed' THEN
    RETURN jsonb_build_object('rows_updated', 0, 'skipped', 'match already completed');
  END IF;

  FOR rec IN
    SELECT
      pm.id,
      pm.player_id,
      pm.opponent_id,
      pm.player_tee_id,
      pm.opponent_tee_id,
      pm.nine_played,
      pm.status AS pm_status
    FROM public.player_matches pm
    WHERE pm.match_id = p_match_id
      AND COALESCE(pm.status, '') <> 'completed'   -- skip individually completed rows too
  LOOP
    SELECT COALESCE(p.index, 0) INTO v_player_index
      FROM public.players p WHERE p.id = rec.player_id;

    SELECT COALESCE(p.index, 0) INTO v_opponent_index
      FROM public.players p WHERE p.id = rec.opponent_id;

    -- Player tee: slope, rating, par for the nine being played
    SELECT
      COALESCE(
        CASE
          WHEN rec.nine_played = 'front' AND t.front_nine_slope IS NOT NULL THEN t.front_nine_slope
          WHEN rec.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL THEN t.back_nine_slope
          ELSE NULL
        END,
        113
      ),
      COALESCE(
        CASE
          WHEN rec.nine_played = 'front' AND t.front_nine_rating IS NOT NULL THEN t.front_nine_rating
          WHEN rec.nine_played = 'back'  AND t.back_nine_rating  IS NOT NULL THEN t.back_nine_rating
          ELSE t.rating / 2.0
        END,
        0
      ),
      COALESCE(
        CASE
          WHEN rec.nine_played = 'front' AND t.par_front IS NOT NULL THEN t.par_front
          WHEN rec.nine_played = 'back'  AND t.par_back  IS NOT NULL THEN t.par_back
          ELSE 36
        END,
        36
      )
      INTO v_player_slope, v_player_rating, v_player_par
      FROM public.tees t WHERE t.id = rec.player_tee_id;

    IF v_player_slope IS NULL THEN v_player_slope := 113; END IF;

    -- Opponent tee: slope, rating, par (falls back to player tee if no opponent tee set)
    SELECT
      COALESCE(
        CASE
          WHEN rec.nine_played = 'front' AND t.front_nine_slope IS NOT NULL THEN t.front_nine_slope
          WHEN rec.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL THEN t.back_nine_slope
          ELSE NULL
        END,
        113
      ),
      COALESCE(
        CASE
          WHEN rec.nine_played = 'front' AND t.front_nine_rating IS NOT NULL THEN t.front_nine_rating
          WHEN rec.nine_played = 'back'  AND t.back_nine_rating  IS NOT NULL THEN t.back_nine_rating
          ELSE t.rating / 2.0
        END,
        0
      ),
      COALESCE(
        CASE
          WHEN rec.nine_played = 'front' AND t.par_front IS NOT NULL THEN t.par_front
          WHEN rec.nine_played = 'back'  AND t.par_back  IS NOT NULL THEN t.par_back
          ELSE 36
        END,
        36
      )
      INTO v_opponent_slope, v_opponent_rating, v_opponent_par
      FROM public.tees t
     WHERE t.id = COALESCE(rec.opponent_tee_id, rec.player_tee_id);

    IF v_opponent_slope IS NULL THEN v_opponent_slope := 113; END IF;

    -- 9-hole course handicap (WHS formula) capped at 20 per SAPS rules.
    v_player_hcp   := LEAST(ROUND((v_player_index   * v_player_slope   / 113.0) + (v_player_rating   - v_player_par)),   20);
    v_opponent_hcp := LEAST(ROUND((v_opponent_index * v_opponent_slope / 113.0) + (v_opponent_rating - v_opponent_par)), 20);

    UPDATE public.player_matches
       SET player_handicap   = v_player_hcp,
           opponent_handicap = v_opponent_hcp,
           updated_at        = NOW()
     WHERE id = rec.id;

    v_rows := v_rows + 1;
  END LOOP;

  RETURN jsonb_build_object('rows_updated', v_rows);
END;
$$;

GRANT EXECUTE ON FUNCTION public.recalculate_player_match_handicaps(uuid) TO authenticated;
