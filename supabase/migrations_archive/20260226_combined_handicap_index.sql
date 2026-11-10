-- Migration: Combined handicap index (match play + tournament scores)
-- Date: 2026-02-26
--
-- Overview:
--   The league wants the handicap index to reflect both 9-hole match play scores
--   AND 18-hole tournament scores, weighted at the season level.
--
--   Default weights: match play 66%, tournament 34%.
--   Season admins can change these weights for future seasons without affecting
--   prior seasons' historical indexes.
--
-- Formula:
--   match_index      = compute_player_index_from_gross(player_id)
--                      (lowest 8 of last 20 nine-hole differentials × 0.96, 1dp)
--
--   tournament_index = best_N of last_M 18-hole tournament differentials,
--                      averaged × 0.96, divided by 2 to convert to 9-hole scale,
--                      truncated to 1dp.  NULL if no tournament scores exist.
--
--   combined_raw  = CASE
--                     WHEN tournament_index IS NULL
--                       THEN match_index              -- no tournament data: pure match
--                     ELSE match_index  * match_weight
--                        + tournament_index * tournament_weight
--                   END
--
--   Gate / Blend / Cap still applied on top by update_player_index_combined.
--
-- 18-hole tournament differential formula (WHS):
--   diff = (gross - course_rating) * 113 / slope
--   (full 18-hole values from tees.rating / tees.slope)
--   Converted to 9h-equivalent by dividing by 2 for blending with match index.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1.  Add handicap config columns to seasons
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.seasons
  ADD COLUMN IF NOT EXISTS handicap_match_weight       numeric(4,3) NOT NULL DEFAULT 0.660,
  ADD COLUMN IF NOT EXISTS handicap_tournament_weight  numeric(4,3) NOT NULL DEFAULT 0.340,
  ADD COLUMN IF NOT EXISTS handicap_tournament_best_n  integer      NULL,     -- NULL = use all available
  ADD COLUMN IF NOT EXISTS handicap_tournament_last_m  integer      NULL;     -- NULL = use all available

COMMENT ON COLUMN public.seasons.handicap_match_weight
  IS 'Weight applied to the match-play index when blending with tournament index (0–1). Default 0.66.';
COMMENT ON COLUMN public.seasons.handicap_tournament_weight
  IS 'Weight applied to the tournament index when blending with match index (0–1). Default 0.34.';
COMMENT ON COLUMN public.seasons.handicap_tournament_best_n
  IS 'Take the best N differentials from the tournament pool. NULL = use all.';
COMMENT ON COLUMN public.seasons.handicap_tournament_last_m
  IS 'Only look at the last M tournament rounds. NULL = use all.';


-- ─────────────────────────────────────────────────────────────────────────────
-- 2.  get_player_tournament_differentials(p_player_id, p_season_id)
--     Returns 18-hole tournament differentials for a player in a season,
--     applying last_m and best_n constraints from the season config.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_player_tournament_differentials(
  p_player_id uuid,
  p_season_id uuid
)
RETURNS TABLE(
  tournament_score_id  uuid,
  tournament_name      text,
  round_date           date,
  gross_total          integer,
  rating               numeric,
  slope                integer,
  differential_18h     numeric,   -- full 18-hole differential
  differential_9h_eq   numeric    -- ÷2, for blending with 9h match index
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_last_m integer;
  v_best_n integer;
BEGIN
  -- Pull season config (default best_n to 8, matching match play best-8-of-20)
  SELECT s.handicap_tournament_last_m,
         COALESCE(s.handicap_tournament_best_n, 8)
    INTO v_last_m, v_best_n
    FROM public.seasons s
   WHERE s.id = p_season_id;

  -- Fallback if season not found
  IF v_best_n IS NULL THEN v_best_n := 8; END IF;

  RETURN QUERY
  WITH round_totals AS (
    -- Sum hole-by-hole scores into per-round gross totals
    SELECT
      ts.round_id,
      ts.tournament_id,
      ts.player_id,
      SUM(ts.score)::integer  AS gross_total,
      COUNT(ts.hole_number)   AS holes_played
    FROM public.tournament_scores ts
    WHERE ts.player_id = p_player_id
    GROUP BY ts.round_id, ts.tournament_id, ts.player_id
    HAVING COUNT(ts.hole_number) = 18  -- only complete 18-hole rounds
  ),
  raw AS (
    SELECT
      rt.round_id                                AS tournament_score_id,
      t.name                                     AS tournament_name,
      tr.date                                    AS round_date,
      rt.gross_total                             AS gross_total,
      tee.rating                                 AS rating,
      tee.slope                                  AS slope,
      CASE
        WHEN tee.slope IS NULL OR tee.slope <= 0 OR tee.rating IS NULL THEN NULL
        ELSE ROUND((rt.gross_total - tee.rating) * 113.0 / tee.slope, 2)
      END                                        AS differential_18h
    FROM round_totals rt
    JOIN public.tournaments t
      ON t.id = rt.tournament_id
    JOIN public.tournament_rounds tr
      ON tr.id = rt.round_id
    -- Get the Blue tee for the tournament's course as default
    LEFT JOIN public.tees tee
      ON tee.course_id = t.course_id
     AND lower(tee.name) = 'blue'
    WHERE t.season_id = p_season_id
    ORDER BY tr.date DESC
  ),
  last_m_pool AS (
    SELECT *
      FROM raw
     LIMIT CASE WHEN v_last_m IS NOT NULL THEN v_last_m ELSE 2147483647 END
  ),
  best_n_pool AS (
    SELECT *
      FROM last_m_pool
     WHERE differential_18h IS NOT NULL
     ORDER BY differential_18h ASC
     LIMIT CASE WHEN v_best_n IS NOT NULL THEN v_best_n ELSE 2147483647 END
  )
  SELECT
    b.tournament_score_id,
    b.tournament_name,
    b.round_date,
    b.gross_total,
    b.rating,
    b.slope,
    b.differential_18h,
    ROUND(b.differential_18h / 2.0, 2)   AS differential_9h_eq
  FROM best_n_pool b;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_differentials(uuid, uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 3.  compute_player_tournament_index(p_player_id, p_season_id)
--     Averages the 9h-equivalent differentials × 0.96, rounded to 1dp.
--     Returns NULL when no tournament scores exist for the season.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.compute_player_tournament_index(
  p_player_id uuid,
  p_season_id uuid
)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN COUNT(*) = 0 THEN NULL
    ELSE ROUND(AVG(d.differential_9h_eq) * 0.96, 1)
  END
  FROM public.get_player_tournament_differentials(p_player_id, p_season_id) d
  WHERE d.differential_9h_eq IS NOT NULL;
$$;

GRANT EXECUTE ON FUNCTION public.compute_player_tournament_index(uuid, uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 4.  update_player_index_combined(p_player_id)
--     Blends the match-play index and tournament index using the active
--     season's weight configuration, then applies the gate/blend/cap policy
--     and writes players.index.
--
--     Logic:
--       - Get match_index from compute_player_index_from_gross (may be NULL)
--       - Get active season_id
--       - Get tournament_index from compute_player_tournament_index (may be NULL)
--       - If both NULL: return NULL (no data at all)
--       - If only tournament NULL: use match_index as-is (pure match play)
--       - If only match NULL: use tournament_index as-is (rare edge case)
--       - If both present: weighted blend using season config
--       - Apply cap: clamp movement to ±1.0 from current stored index
--       - Write players.index
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_player_index_combined(p_player_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_match_index       numeric;
  v_tournament_index  numeric;
  v_season_id         uuid;
  v_match_weight      numeric;
  v_tournament_weight numeric;
  v_combined_raw      numeric;
  v_current_index     numeric;
  v_new_index         numeric;
  v_cap               numeric := 1.0;
BEGIN
  -- 1. Match-play index (existing function, gate/blend already inside it for
  --    round count, but we need the raw computed value for blending)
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
    RETURN NULL;                            -- no data at all, leave index unchanged
  ELSIF v_tournament_index IS NULL THEN
    v_combined_raw := v_match_index;        -- no tournament data: pure match play
  ELSIF v_match_index IS NULL THEN
    v_combined_raw := v_tournament_index;   -- no match data: pure tournament
  ELSE
    -- Weighted blend using season config (defaults to 66/34)
    v_combined_raw := ROUND(
      v_match_index      * COALESCE(v_match_weight,      0.660)
    + v_tournament_index * COALESCE(v_tournament_weight, 0.340),
      1
    );
  END IF;

  -- 5. Cap: limit movement to ±1.0 from the currently stored index
  SELECT p.index INTO v_current_index
    FROM public.players p
   WHERE p.id = p_player_id;

  IF v_current_index IS NOT NULL THEN
    v_new_index := GREATEST(v_current_index - v_cap,
                    LEAST(v_current_index + v_cap, v_combined_raw));
  ELSE
    v_new_index := v_combined_raw;
  END IF;

  v_new_index := TRUNC(v_new_index, 1);

  -- 6. Write
  UPDATE public.players
     SET index      = v_new_index,
         updated_at = NOW()
   WHERE id = p_player_id;

  RETURN v_new_index;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_player_index_combined(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 5.  update_all_player_indexes — redirect to combined function
--     Replaces the existing admin batch function so it uses the new blended calc.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_all_player_indexes()
RETURNS TABLE(player_id uuid, player_name text, new_index numeric, updated boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player RECORD;
  v_result numeric;
BEGIN
  FOR v_player IN
    SELECT p.id, p.name FROM public.players p WHERE p.is_active = TRUE
  LOOP
    v_result := public.update_player_index_combined(v_player.id);
    player_id   := v_player.id;
    player_name := v_player.name;
    new_index   := v_result;
    updated     := (v_result IS NOT NULL);
    RETURN NEXT;
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_all_player_indexes() TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 6.  Update the player_matches trigger to call update_player_index_combined
--     (replaces the one added in 20260225_fix_9h_handicap_differential.sql)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.trg_update_index_on_gross_set()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.gross_score IS NULL AND NEW.gross_score IS NOT NULL THEN
    PERFORM public.update_player_index_combined(NEW.player_id);
    IF NEW.opponent_id IS NOT NULL THEN
      PERFORM public.update_player_index_combined(NEW.opponent_id);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Trigger already exists from previous migration — no need to recreate,
-- just replacing the function body above is sufficient.
-- But if it was never created, ensure it exists:
DROP TRIGGER IF EXISTS trigger_update_player_index_on_gross ON public.player_matches;
CREATE TRIGGER trigger_update_player_index_on_gross
  AFTER UPDATE ON public.player_matches
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_update_index_on_gross_set();


-- ─────────────────────────────────────────────────────────────────────────────
-- 7.  New trigger on tournament_scores — fire index update when a tournament
--     round score is entered or updated with a gross_score.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.trg_update_index_on_tournament_score()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_id uuid;
BEGIN
  -- Resolve player_id from tournament_players
  SELECT tp.player_id INTO v_player_id
    FROM public.tournament_players tp
   WHERE tp.id = NEW.tournament_player_id;

  IF v_player_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Fire on INSERT with gross_score, or UPDATE where gross_score is newly set
  IF (TG_OP = 'INSERT' AND NEW.gross_score IS NOT NULL)
  OR (TG_OP = 'UPDATE' AND OLD.gross_score IS DISTINCT FROM NEW.gross_score AND NEW.gross_score IS NOT NULL)
  THEN
    PERFORM public.update_player_index_combined(v_player_id);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_update_index_on_tournament_score ON public.tournament_scores;
CREATE TRIGGER trigger_update_index_on_tournament_score
  AFTER INSERT OR UPDATE ON public.tournament_scores
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_update_index_on_tournament_score();
