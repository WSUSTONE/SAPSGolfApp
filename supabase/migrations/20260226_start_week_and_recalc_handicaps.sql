-- ─────────────────────────────────────────────────────────────────────────────
-- 1.  recalculate_player_match_handicaps(p_match_id uuid)
--     Recalculates player_handicap / opponent_handicap for every player_match
--     row in the given team match using the current players.index and the
--     9-hole slope for each player's assigned tee.
--
--     Formula: ROUND( (index * slope / 113) / 2 )
--       • Divides by 2 because slope is the full 18-hole slope and these are
--         9-hole matches.
--       • Falls back to slope 113 when tee data is missing (net = gross).
--
--     Returns: JSON  { rows_updated: integer }
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.recalculate_player_match_handicaps(
  p_match_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows integer := 0;
  rec    record;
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
    -- Resolve player index
    SELECT COALESCE(p.index, 0)
      INTO v_player_index
      FROM public.players p
     WHERE p.id = rec.player_id;

    -- Resolve opponent index
    SELECT COALESCE(p.index, 0)
      INTO v_opponent_index
      FROM public.players p
     WHERE p.id = rec.opponent_id;

    -- Resolve player 9-hole slope
    SELECT COALESCE(
             CASE
               WHEN rec.nine_played = 'front' AND t.front_nine_slope IS NOT NULL THEN t.front_nine_slope
               WHEN rec.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL THEN t.back_nine_slope
               ELSE t.slope
             END,
             113
           )
      INTO v_player_slope
      FROM public.tees t
     WHERE t.id = rec.player_tee_id;

    IF v_player_slope IS NULL THEN
      v_player_slope := 113;
    END IF;

    -- Resolve opponent 9-hole slope (use their tee if set, else player's tee)
    SELECT COALESCE(
             CASE
               WHEN rec.nine_played = 'front' AND t.front_nine_slope IS NOT NULL THEN t.front_nine_slope
               WHEN rec.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL THEN t.back_nine_slope
               ELSE t.slope
             END,
             113
           )
      INTO v_opponent_slope
      FROM public.tees t
     WHERE t.id = COALESCE(rec.opponent_tee_id, rec.player_tee_id);

    IF v_opponent_slope IS NULL THEN
      v_opponent_slope := 113;
    END IF;

    -- 9-hole course handicap = ROUND( index * slope / 113 / 2 )
    v_player_hcp   := ROUND(v_player_index   * v_player_slope   / 113.0 / 2.0);
    v_opponent_hcp := ROUND(v_opponent_index * v_opponent_slope / 113.0 / 2.0);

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


-- ─────────────────────────────────────────────────────────────────────────────
-- 2.  start_week(p_week_number integer, p_season_id uuid)
--     Recalculates AND locks handicaps for all player matches in a given week,
--     then transitions their parent match status from 'scheduled' → 'upcoming'.
--
--     Steps:
--       1. Find all matches for the week (filtered by season if provided).
--       2. Call recalculate_player_match_handicaps() for each match.
--       3. Update matches.status = 'upcoming' where status = 'scheduled'.
--
--     Returns: JSON  { player_matches_updated: integer, matches_updated: integer }
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.start_week(
  p_week_number integer,
  p_season_id   uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_match         record;
  v_pm_updated    integer := 0;
  v_m_updated     integer := 0;
  v_recalc_result jsonb;
BEGIN
  FOR v_match IN
    SELECT m.id
      FROM public.matches m
     WHERE m.week_number = p_week_number
       AND (p_season_id IS NULL OR m.season_id = p_season_id)
       AND m.status IN ('scheduled', 'upcoming')
  LOOP
    -- Recalculate handicaps for this match
    v_recalc_result := public.recalculate_player_match_handicaps(v_match.id);
    v_pm_updated := v_pm_updated + COALESCE((v_recalc_result->>'rows_updated')::integer, 0);

    -- Transition scheduled → upcoming
    UPDATE public.matches
       SET status     = 'upcoming',
           updated_at = NOW()
     WHERE id     = v_match.id
       AND status = 'scheduled';

    IF FOUND THEN
      v_m_updated := v_m_updated + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'player_matches_updated', v_pm_updated,
    'matches_updated',        v_m_updated
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.start_week(integer, uuid) TO authenticated;
