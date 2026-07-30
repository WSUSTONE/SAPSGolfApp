-- =============================================================================
-- admin_group_best_ball_tee_times: build a best-ball week's tee sheet.
--
-- A best-ball team match spans both nines: each pairing (two positions, all four
-- players) plays ONE nine as a foursome. To play the field in parallel, front
-- and back run as a two-tee start -- at each tee-time block one front foursome
-- and one back foursome go off together.
--
-- This function, for the whole week's best-ball matches:
--   1. Groups each match's 6 positional player_matches into its 3 pairs, per the
--      week's pairing set (below).
--   2. Optionally stamps each pair's nine from p_pair_nines (one named position
--      sets both positions of the pair), then recomputes that match's 9-hole
--      handicaps (front/back slope/rating/par differ).
--   3. Assigns each pair (foursome) a tee time, staggering FRONT and BACK
--      independently from p_first_tee_time by p_gap_minutes -- so the first front
--      foursome and first back foursome share the first block, etc. Foursomes are
--      pulled across all matches (in match-id order) until the pools are empty.
--
-- Pairing set mirrors get_best_ball_match_result EXACTLY:
--   set 1 (week <= playoff_start_week): 1&6, 2&5, 3&4
--   set 2 (week  > playoff_start_week): 1&4, 2&5, 3&6
--
-- Parameters:
--   p_first_tee_time  first block, e.g. 15:10 for 3:10 PM (default: week's
--                     earliest existing best-ball tee time, else 08:00)
--   p_gap_minutes     minutes between blocks on a nine (default 10)
--   p_pair_nines      optional jsonb like {"1":"back","2":"front","3":"back"};
--                     key = ANY one position of the pair, value = its nine.
--
-- player_matches.tee_time is a TEXT column ('HH:MM:SS'). Only tee_time (+
-- optionally nine_played and recomputed handicaps) is touched. Safe to re-run.
-- =============================================================================

DROP FUNCTION IF EXISTS public.admin_group_best_ball_tee_times(uuid, integer, time, integer);
DROP FUNCTION IF EXISTS public.admin_group_best_ball_tee_times(uuid, integer, time, integer, jsonb);

CREATE OR REPLACE FUNCTION public.admin_group_best_ball_tee_times(
  p_season_id      uuid,
  p_week           integer,
  p_first_tee_time time    DEFAULT NULL,
  p_gap_minutes    integer DEFAULT 10,
  p_pair_nines     jsonb   DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin   boolean;
  v_season     uuid;
  v_w1         integer;
  v_set        integer;
  v_first      time;
  v_gap        integer := GREATEST(1, COALESCE(p_gap_minutes, 10));
  v_match      uuid;
  v_slot       integer;
  v_front_ctr  integer := 0;   -- global front-nine block counter across all matches
  v_back_ctr   integer := 0;   -- global back-nine block counter across all matches
  v_slot_nine  text;
  v_tee        text;
  v_matches    integer := 0;
  v_updated    integer := 0;
  v_nines_set  integer := 0;
  v_rows       integer;
  v_key        text;
  v_nine_val   text;
  v_key_slot   integer;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN RAISE EXCEPTION 'Admin access required'; END IF;

  IF p_week IS NULL THEN RAISE EXCEPTION 'p_week is required'; END IF;

  v_season := COALESCE(p_season_id, (SELECT id FROM public.seasons WHERE is_active = true LIMIT 1));
  IF v_season IS NULL THEN RAISE EXCEPTION 'No season_id provided and no active season found'; END IF;

  SELECT playoff_start_week INTO v_w1 FROM public.seasons WHERE id = v_season;
  v_set := CASE WHEN p_week <= COALESCE(v_w1, p_week) THEN 1 ELSE 2 END;

  -- Validate any supplied pair nines up front.
  IF p_pair_nines IS NOT NULL THEN
    FOR v_key IN SELECT jsonb_object_keys(p_pair_nines) LOOP
      v_nine_val := lower(p_pair_nines->>v_key);
      IF v_nine_val NOT IN ('front', 'back') THEN
        RAISE EXCEPTION 'p_pair_nines values must be "front" or "back" (got "%" for position %)', v_nine_val, v_key;
      END IF;
      IF v_key::int NOT BETWEEN 1 AND 6 THEN
        RAISE EXCEPTION 'p_pair_nines keys must be positions 1-6 (got %)', v_key;
      END IF;
    END LOOP;
  END IF;

  -- Base tee time: caller override, else the week's earliest existing best-ball
  -- tee time, else 08:00. tee_time is TEXT, so cast to time for the MIN.
  v_first := COALESCE(
    p_first_tee_time,
    (SELECT MIN(pm.tee_time::time)
       FROM public.player_matches pm
       JOIN public.matches m ON m.id = pm.match_id
      WHERE m.season_id = v_season
        AND m.week_number = p_week
        AND m.is_best_ball
        AND pm.tee_time IS NOT NULL
        AND pm.tee_time <> ''),
    TIME '08:00'
  );

  FOR v_match IN
    SELECT id FROM public.matches
     WHERE season_id = v_season AND week_number = p_week AND is_best_ball
     ORDER BY id
  LOOP
    v_matches := v_matches + 1;

    -- 1) Set the nine per pair FIRST (so tee-time staggering can read it).
    IF p_pair_nines IS NOT NULL THEN
      FOR v_key IN SELECT jsonb_object_keys(p_pair_nines) LOOP
        v_nine_val := lower(p_pair_nines->>v_key);
        v_key_slot := CASE
              WHEN v_set = 1 THEN (CASE v_key::int WHEN 1 THEN 1 WHEN 6 THEN 1 WHEN 2 THEN 2 WHEN 5 THEN 2 WHEN 3 THEN 3 WHEN 4 THEN 3 END)
              ELSE                 (CASE v_key::int WHEN 1 THEN 1 WHEN 4 THEN 1 WHEN 2 THEN 2 WHEN 5 THEN 2 WHEN 3 THEN 3 WHEN 6 THEN 3 END)
            END;
        UPDATE public.player_matches pm
           SET nine_played = v_nine_val, updated_at = now()
         WHERE pm.match_id = v_match
           AND (CASE
                  WHEN v_set = 1 THEN (CASE pm.position WHEN 1 THEN 1 WHEN 6 THEN 1 WHEN 2 THEN 2 WHEN 5 THEN 2 WHEN 3 THEN 3 WHEN 4 THEN 3 END)
                  ELSE                 (CASE pm.position WHEN 1 THEN 1 WHEN 4 THEN 1 WHEN 2 THEN 2 WHEN 5 THEN 2 WHEN 3 THEN 3 WHEN 6 THEN 3 END)
                END) = v_key_slot;
        GET DIAGNOSTICS v_rows = ROW_COUNT;
        v_nines_set := v_nines_set + v_rows;
      END LOOP;
    END IF;

    -- 2) Assign each pair (foursome) a tee time, staggering front/back
    --    independently so the two nines run as a parallel two-tee start.
    FOR v_slot IN 1..3 LOOP
      -- The nine this pair plays (both positions share it; default front).
      SELECT nine_played INTO v_slot_nine
        FROM public.player_matches pm
       WHERE pm.match_id = v_match
         AND (CASE
                WHEN v_set = 1 THEN (CASE pm.position WHEN 1 THEN 1 WHEN 6 THEN 1 WHEN 2 THEN 2 WHEN 5 THEN 2 WHEN 3 THEN 3 WHEN 4 THEN 3 END)
                ELSE                 (CASE pm.position WHEN 1 THEN 1 WHEN 4 THEN 1 WHEN 2 THEN 2 WHEN 5 THEN 2 WHEN 3 THEN 3 WHEN 6 THEN 3 END)
              END) = v_slot
         AND pm.nine_played IS NOT NULL
       LIMIT 1;
      v_slot_nine := COALESCE(v_slot_nine, 'front');

      IF v_slot_nine = 'back' THEN
        v_tee := to_char(v_first + ((v_back_ctr * v_gap) || ' minutes')::interval, 'HH24:MI:SS');
        v_back_ctr := v_back_ctr + 1;
      ELSE
        v_tee := to_char(v_first + ((v_front_ctr * v_gap) || ' minutes')::interval, 'HH24:MI:SS');
        v_front_ctr := v_front_ctr + 1;
      END IF;

      UPDATE public.player_matches pm
         SET tee_time = v_tee, updated_at = now()
       WHERE pm.match_id = v_match
         AND (CASE
                WHEN v_set = 1 THEN (CASE pm.position WHEN 1 THEN 1 WHEN 6 THEN 1 WHEN 2 THEN 2 WHEN 5 THEN 2 WHEN 3 THEN 3 WHEN 4 THEN 3 END)
                ELSE                 (CASE pm.position WHEN 1 THEN 1 WHEN 4 THEN 1 WHEN 2 THEN 2 WHEN 5 THEN 2 WHEN 3 THEN 3 WHEN 6 THEN 3 END)
              END) = v_slot;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_updated := v_updated + v_rows;
    END LOOP;

    -- Nine drives front/back slope/rating/par -> recompute this match's
    -- 9-hole handicaps (no-op on already-completed matches).
    IF p_pair_nines IS NOT NULL THEN
      PERFORM public.recalculate_player_match_handicaps(v_match);
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'success',                true,
    'season_id',              v_season,
    'week',                   p_week,
    'pairing_set',            v_set,   -- 1 = 1&6/2&5/3&4, 2 = 1&4/2&5/3&6
    'gap_minutes',            v_gap,
    'first_tee',              to_char(v_first, 'HH24:MI'),
    'matches',                v_matches,
    'front_groups',           v_front_ctr,
    'back_groups',            v_back_ctr,
    'player_matches_updated', v_updated,
    'nines_updated',          v_nines_set
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_group_best_ball_tee_times(uuid, integer, time, integer, jsonb) TO authenticated;
