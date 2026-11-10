-- Migration: Pad scores when player has fewer than target count
-- Date: 2026-03-19
--
-- Problem:
--   Players with fewer than 20 match play scores, or fewer than best_n tournament
--   scores, were getting an under-representative index (or NULL) because the pool
--   was too small to pick a meaningful "best 8".
--
-- Fix:
--   If a player has N actual scores and the target pool size is T (20 for match,
--   best_n for tournament):
--     • Repeat each differential CEIL(T / N) times using CROSS JOIN generate_series
--     • Limit the padded pool to T rows, ordered ASC (lowest differentials first)
--     • Then take the best 8 from that padded pool × 0.96
--
--   Key rules preserved:
--     • Zero match scores         → NULL  (gate in update_player_index keeps seed)
--     • Zero tournament scores    → NULL  (combined index uses match-only; no 34%×0)
--     • Gate/blend/cap logic in update_player_index_from_gross is unchanged
--
-- Example:
--   Player has 6 match play differentials [8, 9, 10, 11, 12, 13]
--   CEIL(20/6) = 4  →  padded pool (24 rows, LIMIT 20, ordered ASC):
--     [8, 8, 8, 8, 9, 9, 9, 9, 10, 10, 10, 10, 11, 11, 11, 11, 12, 12, 12, 12]
--   Lowest 8: [8, 8, 8, 8, 9, 9, 9, 9]  →  avg = 8.5  →  × 0.96 = 8.2

-- =============================================================================
-- 1.  compute_player_index_from_gross
--     Pads match play differentials to 20, then takes lowest 8 × 0.96
-- =============================================================================
CREATE OR REPLACE FUNCTION public.compute_player_index_from_gross(p_player_id uuid)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH raw AS (
    -- Up to 20 actual nine-hole differentials (get_player_last_20_gross already limits to 20)
    SELECT d.differential
    FROM public.get_player_9h_differentials(p_player_id) d
    WHERE d.differential IS NOT NULL
  ),
  raw_count AS (
    SELECT COUNT(*) AS n FROM raw
  ),
  padded AS (
    -- Repeat each differential CEIL(20 / n) times, then slice to exactly 20 rows
    -- ordered ASC so the repetition favours the lowest differentials
    SELECT r.differential
    FROM raw r
    CROSS JOIN generate_series(
      1,
      GREATEST(1, CEIL(20.0 / NULLIF((SELECT n FROM raw_count), 0))::integer)
    ) gs
    ORDER BY r.differential ASC
    LIMIT 20
  ),
  best8 AS (
    SELECT differential FROM padded ORDER BY differential ASC LIMIT 8
  )
  SELECT
    CASE
      WHEN (SELECT n FROM raw_count) = 0 THEN NULL          -- no scores at all
      ELSE ROUND(AVG(b.differential) * 0.96, 1)
    END
  FROM best8 b;
$$;

GRANT EXECUTE ON FUNCTION public.compute_player_index_from_gross(uuid) TO authenticated;


-- =============================================================================
-- 2.  compute_player_tournament_index
--     Pads tournament differentials to best_n, then averages × 0.96
--     Zero tournament scores → NULL (no phantom 34% × 0 contribution)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.compute_player_tournament_index(
  p_player_id uuid,
  p_season_id uuid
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
  -- Pull season config; default to 8 (matches match-play best-8-of-20)
  SELECT COALESCE(s.handicap_tournament_best_n, 8)
    INTO v_best_n
    FROM public.seasons s
   WHERE s.id = p_season_id;

  IF v_best_n IS NULL THEN v_best_n := 8; END IF;

  RETURN (
    WITH raw AS (
      -- get_player_tournament_differentials already applies last_m and best_n
      -- filtering, returning the lowest differentials available
      SELECT d.differential_9h_eq
      FROM public.get_player_tournament_differentials(p_player_id, p_season_id) d
      WHERE d.differential_9h_eq IS NOT NULL
    ),
    raw_count AS (
      SELECT COUNT(*) AS n FROM raw
    ),
    padded AS (
      -- Repeat each differential CEIL(best_n / n) times, slice to best_n rows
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
        WHEN (SELECT n FROM raw_count) = 0 THEN NULL   -- no tournament rounds → no contribution
        ELSE ROUND(AVG(p.differential_9h_eq) * 0.96, 1)
      END
    FROM padded p
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.compute_player_tournament_index(uuid, uuid) TO authenticated;


-- =============================================================================
-- Verification query (run manually after deploying)
-- =============================================================================
-- SELECT
--   p.name,
--   (SELECT COUNT(*) FROM public.get_player_9h_differentials(p.id) WHERE differential IS NOT NULL) AS match_score_count,
--   public.compute_player_index_from_gross(p.id) AS match_index_padded,
--   public.compute_player_tournament_index(p.id, s.id) AS tournament_index_padded,
--   p.index AS current_stored_index
-- FROM public.players p
-- CROSS JOIN (SELECT id FROM public.seasons WHERE is_active = true LIMIT 1) s
-- WHERE p.is_active = true
-- ORDER BY match_score_count ASC;
