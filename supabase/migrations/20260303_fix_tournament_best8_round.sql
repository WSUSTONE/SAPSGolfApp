-- Hotfix: Tournament index calculation
-- Date: 2026-03-03
--
-- Fixes:
--   1. Default best_n to 8 (matching match play best-8-of-20) when season
--      config handicap_tournament_best_n is NULL.
--   2. Use ROUND instead of TRUNC in compute_player_tournament_index
--      so 4.488 → 4.5 (not 4.4).

-- =============================================================================
-- 1. Fix compute_player_tournament_index: ROUND instead of TRUNC
-- =============================================================================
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


-- =============================================================================
-- 2. Fix get_player_tournament_differentials: default best_n to 8
-- =============================================================================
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
  differential_18h     numeric,
  differential_9h_eq   numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_last_m       integer;
  v_best_n       integer;
  v_real_count   integer;
BEGIN
  -- Pull season config (default best_n to 8, matching match play best-8-of-20)
  SELECT s.handicap_tournament_last_m,
         COALESCE(s.handicap_tournament_best_n, 8)
    INTO v_last_m, v_best_n
    FROM public.seasons s
   WHERE s.id = p_season_id;

  -- Fallback if season not found
  IF v_best_n IS NULL THEN v_best_n := 8; END IF;

  -- Check if player has any real tournament round results for this season
  SELECT COUNT(*)
    INTO v_real_count
    FROM public.tournament_round_results rr
   WHERE rr.player_id       = p_player_id
     AND rr.season_id       = p_season_id
     AND rr.holes_completed = 18
     AND rr.differential    IS NOT NULL;

  IF v_real_count > 0 THEN
    -- ── Real tournament data path ──
    RETURN QUERY
    WITH raw AS (
      SELECT
        rr.id                    AS tournament_score_id,
        t.name                   AS tournament_name,
        tr.date                  AS round_date,
        rr.gross_total           AS gross_total,
        rr.tee_rating            AS rating,
        rr.tee_slope             AS slope,
        rr.differential          AS differential_18h
      FROM public.tournament_round_results rr
      JOIN public.tournaments t       ON t.id  = rr.tournament_id
      JOIN public.tournament_rounds tr ON tr.id = rr.round_id
      WHERE rr.player_id       = p_player_id
        AND rr.season_id       = p_season_id
        AND rr.holes_completed = 18
        AND rr.differential    IS NOT NULL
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
       ORDER BY differential_18h ASC
       LIMIT v_best_n
    )
    SELECT
      b.tournament_score_id,
      b.tournament_name,
      b.round_date,
      b.gross_total,
      b.rating,
      b.slope,
      b.differential_18h,
      ROUND(b.differential_18h / 2.0, 2) AS differential_9h_eq
    FROM best_n_pool b;

  ELSE
    -- ── Historical fallback path ──
    RETURN QUERY
    WITH raw AS (
      SELECT
        hs.id                                  AS tournament_score_id,
        ('Historical: ' || hs.course_nickname) AS tournament_name,
        ('2025-01-01'::date - hs.round_number) AS round_date,
        hs.gross_score                         AS gross_total,
        hs.rating                              AS rating,
        hs.slope                               AS slope,
        hs.differential                        AS differential_9h
      FROM public.historical_tournament_scores hs
      WHERE hs.player_id = p_player_id
        AND (hs.season_id = p_season_id OR hs.season_id IS NULL)
        AND hs.differential IS NOT NULL
      ORDER BY hs.round_number ASC   -- round 1 = newest
    ),
    last_m_pool AS (
      SELECT *
        FROM raw
       LIMIT CASE WHEN v_last_m IS NOT NULL THEN v_last_m ELSE 2147483647 END
    ),
    best_n_pool AS (
      SELECT *
        FROM last_m_pool
       ORDER BY differential_9h ASC
       LIMIT v_best_n
    )
    SELECT
      b.tournament_score_id,
      b.tournament_name,
      b.round_date,
      b.gross_total,
      b.rating,
      b.slope,
      ROUND(b.differential_9h * 2.0, 2) AS differential_18h,
      b.differential_9h                  AS differential_9h_eq
    FROM best_n_pool b;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_differentials(uuid, uuid) TO authenticated;
