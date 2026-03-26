-- =============================================================================
-- Player Match Tee Time & Nine Management RPCs
--
-- 1. admin_move_player_match_pair   – move a player_match to a new tee time
-- 2. admin_update_player_match_nine – update nine_played on a player_match
-- 3. populate_player_matches_for_match
--      Generates ONE record per position pair for a single team vs team match.
--      Uses matches.home_team_id / away_team_id directly (no team_match_pairs).
--      Positions on the same nine are interleaved so extreme positions share a
--      tee time slot (e.g. positions 1 & 6 together, position 3 alone or with
--      a partner from the same nine).
-- 4. populate_player_matches_for_week
--      Generates player_matches for ALL matches in a week in one pass.
--      Tee times are assigned cross-match: for each nine, pairs are ordered
--      so that same-match "extreme" partners (pos 1 & 6) share a slot, then
--      "middle" pairs group with middles from other matches.
--      2 player_match records share each tee time slot per nine.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. admin_move_player_match_pair
--    Updates tee_time on a single player_match (no mirror row).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_move_player_match_pair(
  p_player_match_id uuid,
  p_new_tee_time    text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized');
  END IF;

  UPDATE public.player_matches
     SET tee_time = p_new_tee_time, updated_at = now()
   WHERE id = p_player_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Player match not found');
  END IF;

  RETURN jsonb_build_object(
    'success',         true,
    'player_match_id', p_player_match_id,
    'new_tee_time',    p_new_tee_time
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_move_player_match_pair TO authenticated;

-- -----------------------------------------------------------------------------
-- 2. admin_update_player_match_nine
--    Updates nine_played on a single player_match (no mirror row).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_player_match_nine(
  p_player_match_id uuid,
  p_nine_played     text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized');
  END IF;

  IF p_nine_played NOT IN ('front', 'back') THEN
    RETURN jsonb_build_object('success', false, 'error', 'nine_played must be front or back');
  END IF;

  UPDATE public.player_matches
     SET nine_played = p_nine_played, updated_at = now()
   WHERE id = p_player_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Player match not found');
  END IF;

  RETURN jsonb_build_object(
    'success',         true,
    'player_match_id', p_player_match_id,
    'nine_played',     p_nine_played
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_player_match_nine TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. populate_player_matches_for_match
--
-- ONE record per position pair.  Tee times use interleave ordering within
-- a single match: positions are sorted ascending per nine, then interleaved
-- so the lowest & highest positions on that nine share slot 0, the next pair
-- shares slot 1, etc.  (e.g. front [1,3,6] → order [1,6,3] → slots [0,0,1])
--
-- Interleave rank formula (1-indexed, N positions on the nine):
--   if asc_rank <= ceil(N/2):  interleave_rank = 2 * asc_rank - 1
--   else:                       interleave_rank = 2 * (N - asc_rank + 1)
-- Tee time slot = (interleave_rank - 1) / 2  (integer division)
-- Front and back nines both start from p_first_tee_time independently.
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.populate_player_matches_for_match(uuid, text, time, integer)        CASCADE;
DROP FUNCTION IF EXISTS public.populate_player_matches_for_match(uuid, text, time, integer, jsonb) CASCADE;

CREATE OR REPLACE FUNCTION public.populate_player_matches_for_match(
  p_match_id             uuid,
  p_nine_to_play         text    DEFAULT NULL,
  p_first_tee_time       time    DEFAULT NULL,
  p_tee_time_gap_minutes integer DEFAULT 8,
  p_position_nines       jsonb   DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_match                  RECORD;
  v_season_id              uuid;
  v_course_id              uuid;
  v_home_team_id           uuid;
  v_away_team_id           uuid;
  v_nine_mode              text    := COALESCE(NULLIF(lower(p_nine_to_play), ''), 'mixed');
  v_player_matches_created integer := 0;
  v_result                 json;
BEGIN
  SELECT m.* INTO v_match
    FROM public.matches m
   WHERE m.id = p_match_id;

  IF v_match IS NULL THEN
    RAISE EXCEPTION 'Match not found: %', p_match_id;
  END IF;

  v_season_id    := v_match.season_id;
  v_course_id    := v_match.course_id;
  v_home_team_id := v_match.home_team_id;
  v_away_team_id := v_match.away_team_id;

  DELETE FROM public.player_matches WHERE match_id = p_match_id;

  -- Select pairs in interleave order so extreme positions on the same nine
  -- are adjacent and will share a tee time slot.
  FOR v_match IN
    WITH pairs AS (
      SELECT
        tp_home.player_id AS home_player_id,
        tp_home.position,
        tp_away.player_id AS away_player_id,
        CASE
          WHEN p_position_nines IS NOT NULL
               AND p_position_nines ? tp_home.position::text
            THEN p_position_nines ->> tp_home.position::text
          WHEN v_nine_mode = 'front' THEN 'front'
          WHEN v_nine_mode = 'back'  THEN 'back'
          ELSE CASE WHEN tp_home.position <= 3 THEN 'front' ELSE 'back' END
        END AS nine
      FROM public.team_players tp_home
      JOIN public.team_players tp_away
        ON  tp_away.team_id  = v_away_team_id
        AND tp_away.position = tp_home.position
      WHERE tp_home.team_id = v_home_team_id
    ),
    ranked AS (
      SELECT *,
        row_number() OVER (PARTITION BY nine ORDER BY position) AS asc_rank,
        count(*)     OVER (PARTITION BY nine)                   AS n_total
      FROM pairs
    ),
    interleaved AS (
      SELECT *,
        CASE
          WHEN asc_rank <= (n_total + 1) / 2
            THEN 2 * asc_rank - 1
          ELSE
            2 * (n_total - asc_rank + 1)
        END AS interleave_rank
      FROM ranked
    )
    SELECT
      home_player_id,
      away_player_id,
      position,
      nine,
      interleave_rank,
      -- tee time slot index (same for the two positions that share a slot)
      (interleave_rank - 1) / 2 AS slot_index
    FROM interleaved
    ORDER BY nine, (interleave_rank - 1) / 2, interleave_rank
  LOOP
    DECLARE
      v_home_tee_id uuid;
      v_away_tee_id uuid;
      v_tee_time    time;
    BEGIN
      v_home_tee_id := public.get_player_tee_for_match(
        v_match.home_player_id, v_season_id, v_course_id, v_match.position
      );
      v_away_tee_id := public.get_player_tee_for_match(
        v_match.away_player_id, v_season_id, v_course_id, v_match.position
      );

      -- Both positions in the same slot get the same tee time.
      -- Front and back each start from p_first_tee_time independently.
      IF p_first_tee_time IS NOT NULL THEN
        v_tee_time := (
          p_first_tee_time
          + (v_match.slot_index * p_tee_time_gap_minutes || ' minutes')::interval
        )::time;
      END IF;

      INSERT INTO public.player_matches (
        match_id, player_id, opponent_id, position, nine_played,
        player_tee_id, opponent_tee_id, tee_time, created_at, updated_at
      ) VALUES (
        p_match_id,
        v_match.home_player_id,
        v_match.away_player_id,
        v_match.position,
        v_match.nine,
        v_home_tee_id,
        v_away_tee_id,
        v_tee_time,
        now(), now()
      );

      v_player_matches_created := v_player_matches_created + 1;
    END;
  END LOOP;

  -- Calculate handicaps immediately so they are visible before start_week is called
  IF v_player_matches_created > 0 THEN
    PERFORM public.recalculate_player_match_handicaps(p_match_id);
  END IF;

  v_result := json_build_object(
    'success',                true,
    'match_id',               p_match_id,
    'season_id',              v_season_id,
    'course_id',              v_course_id,
    'player_matches_created', v_player_matches_created,
    'first_tee_time',         p_first_tee_time,
    'tee_time_gap_minutes',   p_tee_time_gap_minutes,
    'position_nines',         p_position_nines
  );

  RETURN v_result;
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object(
    'success',  false,
    'error',    SQLERRM,
    'match_id', p_match_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.populate_player_matches_for_match TO authenticated;

-- -----------------------------------------------------------------------------
-- 4. populate_player_matches_for_week
--
-- Generates all player_matches for an entire week in one pass.
-- Tee times are assigned CROSS-MATCH so that:
--   • Same-match extreme position pairs (e.g. pos 1 & 6 on front) share a slot.
--   • "Middle" position pairs then group with middles from other matches.
--
-- Algorithm per nine:
--   1. Collect all pairs across all matches, compute per-match interleave_rank.
--   2. Compute pair_within_match = (interleave_rank - 1) / 2
--      (0 for the two "extreme" partners, 1 for the next pair, etc.)
--   3. Order globally by (pair_within_match, match_id, interleave_rank).
--      This keeps same-match extreme partners adjacent (they fill one slot),
--      then middles from different matches fill subsequent slots together.
--   4. nine_seq = row_number() - 1  (0-indexed position in the nine's list)
--      tee_time = first_tee_time + (nine_seq / 2) * gap
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.populate_player_matches_for_week(integer, uuid, text, time, integer)        CASCADE;
DROP FUNCTION IF EXISTS public.populate_player_matches_for_week(integer, uuid, text, time, integer, jsonb) CASCADE;

CREATE OR REPLACE FUNCTION public.populate_player_matches_for_week(
  p_week_number          integer,
  p_season_id            uuid    DEFAULT NULL,
  p_nine_to_play         text    DEFAULT NULL,
  p_first_tee_time       time    DEFAULT NULL,
  p_tee_time_gap_minutes integer DEFAULT 8,
  p_position_nines       jsonb   DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_resolved_season_id           uuid;
  v_season_type                  text;
  v_nine_mode                    text := COALESCE(NULLIF(lower(p_nine_to_play), ''), 'mixed');
  v_matches_processed            integer;
  v_total_player_matches_created integer;
  v_match_id                     uuid;
  v_result                       json;
BEGIN
  v_resolved_season_id := p_season_id;

  IF v_resolved_season_id IS NULL THEN
    SELECT s.id INTO v_resolved_season_id
      FROM public.seasons s
     WHERE COALESCE(s.is_active, false) = true
     ORDER BY s.start_date DESC NULLS LAST
     LIMIT 1;
  END IF;

  IF v_resolved_season_id IS NULL THEN
    RAISE EXCEPTION 'No season_id provided and no active season found';
  END IF;

  SELECT s.season_type INTO v_season_type
    FROM public.seasons s
   WHERE s.id = v_resolved_season_id;

  -- Count matches in scope for the result summary
  SELECT count(*) INTO v_matches_processed
    FROM public.matches
   WHERE season_id   = v_resolved_season_id
     AND week_number = p_week_number;

  -- Remove existing player_matches for this week
  DELETE FROM public.player_matches
   WHERE match_id IN (
     SELECT id FROM public.matches
      WHERE season_id   = v_resolved_season_id
        AND week_number = p_week_number
   );

  -- Build and insert all player_matches in one pass with cross-match tee times.
  --
  -- Interleave rank within (match, nine):
  --   asc_rank <= ceil(N/2)  →  2 * asc_rank - 1   (low-end positions: 1, 3, 5 …)
  --   asc_rank  > ceil(N/2)  →  2 * (N - asc_rank + 1)  (high-end positions: 2, 4, 6 …)
  --
  -- Global ordering per nine: (pair_within_match, match_id, interleave_rank)
  --   pair_within_match = (interleave_rank - 1) / 2
  --   This places same-match extreme partners adjacent → they land in the same slot.
  --
  WITH week_matches AS (
    SELECT id AS match_id, home_team_id, away_team_id, season_id, course_id
      FROM public.matches
     WHERE season_id   = v_resolved_season_id
       AND week_number = p_week_number
  ),
  all_pairs AS (
    SELECT
      wm.match_id,
      wm.season_id,
      wm.course_id,
      tp_home.player_id AS home_player_id,
      tp_away.player_id AS away_player_id,
      tp_home.position,
      CASE
        WHEN p_position_nines IS NOT NULL
             AND p_position_nines ? tp_home.position::text
          THEN p_position_nines ->> tp_home.position::text
        WHEN v_nine_mode = 'front' THEN 'front'
        WHEN v_nine_mode = 'back'  THEN 'back'
        ELSE CASE WHEN tp_home.position <= 3 THEN 'front' ELSE 'back' END
      END AS nine
    FROM week_matches wm
    JOIN public.team_players tp_home ON tp_home.team_id = wm.home_team_id
    JOIN public.team_players tp_away
      ON  tp_away.team_id  = wm.away_team_id
      AND tp_away.position = tp_home.position
  ),
  ranked AS (
    SELECT *,
      row_number() OVER (PARTITION BY match_id, nine ORDER BY position) AS asc_rank,
      count(*)     OVER (PARTITION BY match_id, nine)                   AS n_total
    FROM all_pairs
  ),
  interleaved AS (
    SELECT *,
      CASE
        WHEN asc_rank <= (n_total + 1) / 2
          THEN 2 * asc_rank - 1
        ELSE
          2 * (n_total - asc_rank + 1)
      END AS interleave_rank
    FROM ranked
  ),
  ordered AS (
    SELECT *,
      (interleave_rank - 1) / 2 AS pair_within_match,
      -- 0-indexed position within this nine across all matches this week
      (row_number() OVER (
        PARTITION BY nine
        ORDER BY (interleave_rank - 1) / 2, match_id, interleave_rank
      ) - 1) AS nine_seq
    FROM interleaved
  ),
  inserted AS (
    INSERT INTO public.player_matches (
      match_id, player_id, opponent_id, position, nine_played,
      player_tee_id, opponent_tee_id, tee_time, created_at, updated_at
    )
    SELECT
      o.match_id,
      o.home_player_id,
      o.away_player_id,
      o.position,
      o.nine,
      public.get_player_tee_for_match(o.home_player_id, o.season_id, o.course_id, o.position),
      public.get_player_tee_for_match(o.away_player_id, o.season_id, o.course_id, o.position),
      CASE
        WHEN p_first_tee_time IS NOT NULL
          THEN (p_first_tee_time
                + ((o.nine_seq / 2) * p_tee_time_gap_minutes || ' minutes')::interval
               )::time
        ELSE NULL
      END,
      now(), now()
    FROM ordered o
    RETURNING 1
  )
  SELECT count(*) INTO v_total_player_matches_created FROM inserted;

  -- Calculate handicaps immediately for each match so they are visible
  -- before start_week is called
  FOR v_match_id IN
    SELECT id FROM public.matches
     WHERE season_id   = v_resolved_season_id
       AND week_number = p_week_number
  LOOP
    PERFORM public.recalculate_player_match_handicaps(v_match_id);
  END LOOP;

  v_result := json_build_object(
    'success',                true,
    'season_id',              v_resolved_season_id,
    'week_number',            p_week_number,
    'season_type',            v_season_type,
    'matches_processed',      v_matches_processed,
    'player_matches_created', v_total_player_matches_created,
    'position_nines',         p_position_nines
  );

  RETURN v_result;
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object(
    'success',     false,
    'error',       SQLERRM,
    'season_id',   v_resolved_season_id,
    'week_number', p_week_number
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.populate_player_matches_for_week TO authenticated;
