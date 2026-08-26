-- =============================================================================
-- Fix: bring the "as_of" tournament index pipeline in line with the
-- "appears N times in the pool" weighting model introduced by
-- 20260812_weighted_round_appears_n_times.sql.
--
-- Root cause of the Index Trend vs Index Breakdown discrepancy reported on a
-- player profile: the LIVE tournament index (get_player_tournament_differentials
-- / compute_player_tournament_index, used by get_player_index_breakdown) was
-- rewritten in 20260812 to expand 2x/3x rounds into N copies (weight is baked
-- into the pool, plain average of best-N). The parallel "_as_of" pipeline used
-- to write weekly player_index_history snapshots (via
-- admin_backfill_player_index_history) and player_season_recap.starting_index
-- (via finalize_season_recap) was never updated — it still used the OLD
-- sum(differential * score_multiplier) / sum(score_multiplier) weighted-average
-- formula. On a season with any 2x/3x weighted tournament rounds, this produces
-- a different tournament index than the live calculation, which is why the
-- Index Trend chart's last plotted week didn't match the current Index
-- Breakdown's combined index.
--
-- This migration makes get_player_tournament_differentials_as_of and
-- compute_player_tournament_index_as_of mirror the live functions exactly
-- (same expand-into-copies → last-M → best-N → plain-average logic), just
-- bounded by p_as_of_date.
--
-- After applying, re-run admin_backfill_player_index_history for any season
-- with weighted tournament rounds so the stored weekly snapshots reflect the
-- corrected math (weekly history rows are a cache, not auto-recomputed).
-- =============================================================================

-- ── 1. get_player_tournament_differentials_as_of: expand copies, mult = 1 out ──
CREATE OR REPLACE FUNCTION public.get_player_tournament_differentials_as_of(
  p_player_id  uuid,
  p_season_id  uuid,
  p_as_of_date date
)
RETURNS TABLE(
  tournament_score_id  uuid,
  tournament_name      text,
  round_date           date,
  gross_total          integer,
  rating               numeric,
  slope                integer,
  differential_18h     numeric,
  differential_9h_eq   numeric,
  score_multiplier     integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_last_m  integer;
  v_best_n  integer;
BEGIN
  SELECT s.handicap_tournament_last_m,
         COALESCE(s.handicap_tournament_best_n, 8)
    INTO v_last_m, v_best_n
    FROM public.seasons s
   WHERE s.id = p_season_id;

  IF v_best_n IS NULL THEN v_best_n := 8; END IF;

  RETURN QUERY
  WITH all_rounds AS (
    SELECT
      rr.id                AS tournament_score_id,
      CASE
        WHEN rr.nine = 'front' THEN t.name || ' (Front 9)'
        WHEN rr.nine = 'back'  THEN t.name || ' (Back 9)'
        ELSE t.name
      END                  AS tournament_name,
      tr.date              AS round_date,
      rr.gross_total       AS gross_total,
      rr.tee_rating        AS rating,
      rr.tee_slope         AS slope,
      COALESCE(tr.score_multiplier, 1) AS score_multiplier,
      CASE WHEN rr.holes_completed = 18
           THEN rr.differential
           ELSE ROUND(rr.differential * 2.0, 2)
      END                  AS diff_18h,
      CASE WHEN rr.holes_completed = 18
           THEN ROUND(rr.differential / 2.0, 2)
           ELSE rr.differential
      END                  AS diff_9h_eq
    FROM public.tournament_round_results rr
    JOIN public.tournaments t        ON t.id  = rr.tournament_id
    JOIN public.tournament_rounds tr ON tr.id = rr.round_id
    WHERE rr.player_id       = p_player_id
      AND rr.season_id       = p_season_id
      AND rr.holes_completed IN (9, 18)
      AND rr.differential    IS NOT NULL
      AND tr.date            <= p_as_of_date
      -- Mirror the live reader's hold: a tournament only counts once it has
      -- ENDED (as of this date), so the trend never counts an in-progress event.
      AND (t.end_date IS NULL OR t.end_date < p_as_of_date)

    UNION ALL

    SELECT
      hs.id                                   AS tournament_score_id,
      ('Historical: ' || hs.course_nickname)  AS tournament_name,
      ('2025-01-01'::date - hs.round_number)  AS round_date,
      hs.gross_score                          AS gross_total,
      hs.rating                               AS rating,
      hs.slope                                AS slope,
      1                                        AS score_multiplier,
      ROUND(hs.differential * 2.0, 2)         AS diff_18h,
      hs.differential                         AS diff_9h_eq
    FROM public.historical_tournament_scores hs
    WHERE hs.player_id  = p_player_id
      AND (hs.season_id = p_season_id OR hs.season_id IS NULL)
      AND hs.differential IS NOT NULL
      AND ('2025-01-01'::date - hs.round_number) <= p_as_of_date
  ),
  -- A 2×/3× round appears 2/3 times (each nine → N copies) — matches the live
  -- get_player_tournament_differentials expand step.
  expanded AS (
    SELECT ar.tournament_score_id, ar.tournament_name, ar.round_date,
           ar.gross_total, ar.rating, ar.slope, ar.diff_18h, ar.diff_9h_eq
    FROM all_rounds ar
    CROSS JOIN generate_series(1, GREATEST(1, COALESCE(ar.score_multiplier, 1))) g
  ),
  last_m_pool AS (
    SELECT *
      FROM expanded
     ORDER BY round_date DESC, tournament_score_id
     LIMIT CASE WHEN v_last_m IS NOT NULL THEN v_last_m ELSE 2147483647 END
  ),
  best_n_pool AS (
    SELECT *
      FROM last_m_pool
     ORDER BY diff_9h_eq ASC
     LIMIT v_best_n
  )
  SELECT
    b.tournament_score_id,
    b.tournament_name,
    b.round_date,
    b.gross_total,
    b.rating,
    b.slope,
    b.diff_18h    AS differential_18h,
    b.diff_9h_eq  AS differential_9h_eq,
    1             AS score_multiplier   -- copies encode weight; each counts once
  FROM best_n_pool b;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_differentials_as_of(uuid, uuid, date) TO authenticated;


-- ── 2. compute_player_tournament_index_as_of: plain average of the copies ──────
CREATE OR REPLACE FUNCTION public.compute_player_tournament_index_as_of(
  p_player_id  uuid,
  p_season_id  uuid,
  p_as_of_date date
)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_best_n integer;
BEGIN
  SELECT COALESCE(s.handicap_tournament_best_n, 8)
    INTO v_best_n
    FROM public.seasons s
   WHERE s.id = p_season_id;

  IF v_best_n IS NULL THEN v_best_n := 8; END IF;

  RETURN (
    WITH raw AS (
      SELECT d.differential_9h_eq
      FROM public.get_player_tournament_differentials_as_of(p_player_id, p_season_id, p_as_of_date) d
      WHERE d.differential_9h_eq IS NOT NULL
    ),
    raw_count AS (
      SELECT COUNT(*) AS n FROM raw
    ),
    padded AS (
      SELECT r.differential_9h_eq
      FROM raw r
      CROSS JOIN generate_series(
        1,
        GREATEST(1, CEIL(v_best_n::float / NULLIF((SELECT n FROM raw_count), 0))::integer)
      ) gs
      ORDER BY r.differential_9h_eq ASC
      LIMIT v_best_n
    )
    SELECT
      CASE
        WHEN (SELECT n FROM raw_count) = 0 THEN NULL
        ELSE ROUND(AVG(p.differential_9h_eq) * 0.96, 1)
      END
    FROM padded p
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.compute_player_tournament_index_as_of(uuid, uuid, date) TO authenticated;
