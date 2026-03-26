-- =============================================================================
-- Fix 9-hole course handicap formula in recalculate_player_match_handicaps
--
-- players.index is a 9-hole index derived from 9-hole match differentials.
-- tees.front_nine_slope / back_nine_slope are true 9-hole slope ratings.
--
-- Correct formula:  ROUND( index × nine_slope / 113 )
--
-- The previous formula divided by 2, which was only valid when using the
-- full 18-hole slope as a proxy.  With real 9-hole slopes that extra halving
-- produces handicaps that are half of what they should be.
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
  v_rows         integer := 0;
  rec            record;
  v_player_hcp   numeric;
  v_opponent_hcp numeric;
  v_player_slope   integer;
  v_opponent_slope integer;
  v_player_index   numeric;
  v_opponent_index numeric;
BEGIN
  FOR rec IN
    SELECT
      pm.id,
      pm.player_id,
      pm.opponent_id,
      pm.player_tee_id,
      pm.opponent_tee_id,
      pm.nine_played
    FROM public.player_matches pm
    WHERE pm.match_id = p_match_id
  LOOP
    SELECT COALESCE(p.index, 0) INTO v_player_index
      FROM public.players p WHERE p.id = rec.player_id;

    SELECT COALESCE(p.index, 0) INTO v_opponent_index
      FROM public.players p WHERE p.id = rec.opponent_id;

    -- Use the 9-hole slope for the nine being played.
    -- Falls back to full slope when nine-specific slope is not set,
    -- in which case the / 2 is re-applied to approximate a 9-hole value.
    SELECT COALESCE(
             CASE
               WHEN rec.nine_played = 'front' AND t.front_nine_slope IS NOT NULL
                 THEN t.front_nine_slope
               WHEN rec.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL
                 THEN t.back_nine_slope
               ELSE NULL   -- signals fallback below
             END,
             113
           )
      INTO v_player_slope
      FROM public.tees t WHERE t.id = rec.player_tee_id;

    IF v_player_slope IS NULL THEN v_player_slope := 113; END IF;

    SELECT COALESCE(
             CASE
               WHEN rec.nine_played = 'front' AND t.front_nine_slope IS NOT NULL
                 THEN t.front_nine_slope
               WHEN rec.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL
                 THEN t.back_nine_slope
               ELSE NULL
             END,
             113
           )
      INTO v_opponent_slope
      FROM public.tees t
     WHERE t.id = COALESCE(rec.opponent_tee_id, rec.player_tee_id);

    IF v_opponent_slope IS NULL THEN v_opponent_slope := 113; END IF;

    -- 9-hole course handicap:
    --   index is already on a 9-hole scale  →  ROUND( index × nine_slope / 113 )
    v_player_hcp   := ROUND(v_player_index   * v_player_slope   / 113.0);
    v_opponent_hcp := ROUND(v_opponent_index * v_opponent_slope / 113.0);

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
