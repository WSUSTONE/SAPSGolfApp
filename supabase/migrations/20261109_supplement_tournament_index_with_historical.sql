-- Restore the three live tournament index functions to their correct state.
--
-- Production was reverted when 20260619_tournament_index_readers_9h_18h.sql
-- was re-applied manually. That wiped out work from two subsequent migrations:
--   20260629_merge_real_historical_tournament_pool.sql  (UNION ALL merge)
--   20260812_weighted_round_appears_n_times.sql         (copy expansion, times_counted)
--
-- This migration re-applies the definitive logic:
--   • get_player_tournament_differentials  — from 20260812 (expand copies, UNION ALL)
--   • compute_player_tournament_index      — from 20260812 (plain avg of copies)
--   • get_player_tournament_handicap_card  — from 20260812 (times_counted, total_copies)
--   • get_player_index_breakdown           — from 20260629 (mixed source label)


-- ─────────────────────────────────────────────────────────────────────────────
-- 1. get_player_tournament_differentials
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
  differential_18h     numeric,
  differential_9h_eq   numeric,
  score_multiplier     integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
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
    -- Real tournament rounds (9h rows and split 18h rows)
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
      AND (t.end_date IS NULL
           OR t.end_date < (now() AT TIME ZONE 'America/New_York')::date)

    UNION ALL

    -- Historical differentials (always 9h-equivalent, always 1×)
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
  ),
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
    1             AS score_multiplier
  FROM best_n_pool b;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_differentials(uuid, uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. compute_player_tournament_index
-- ─────────────────────────────────────────────────────────────────────────────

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
  SELECT COALESCE(s.handicap_tournament_best_n, 8)
    INTO v_best_n
    FROM public.seasons s
   WHERE s.id = p_season_id;

  IF v_best_n IS NULL THEN v_best_n := 8; END IF;

  RETURN (
    WITH raw AS (
      SELECT d.differential_9h_eq
      FROM public.get_player_tournament_differentials(p_player_id, p_season_id) d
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

GRANT EXECUTE ON FUNCTION public.compute_player_tournament_index(uuid, uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. get_player_tournament_handicap_card
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_player_tournament_handicap_card(
  p_player_id uuid,
  p_season_id uuid DEFAULT NULL
)
RETURNS TABLE(
  row_id             uuid,
  source             text,
  tournament_name    text,
  round_date         date,
  course_nickname    text,
  gross_score        integer,
  rating             numeric,
  slope              integer,
  differential_9h    numeric,
  is_used            boolean,
  times_counted      integer,
  total_copies       integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_season_id uuid;
  v_last_m    integer;
BEGIN
  IF p_season_id IS NOT NULL THEN
    v_season_id := p_season_id;
  ELSE
    SELECT s.id INTO v_season_id FROM public.seasons s WHERE s.is_active = TRUE LIMIT 1;
  END IF;

  IF v_season_id IS NULL THEN RETURN; END IF;

  SELECT s.handicap_tournament_last_m INTO v_last_m
    FROM public.seasons s WHERE s.id = v_season_id;

  RETURN QUERY
  WITH all_rounds AS (
    SELECT
      rr.id                  AS id,
      'real'::text           AS source,
      CASE
        WHEN rr.nine = 'front' THEN t.name || ' (Front 9)'
        WHEN rr.nine = 'back'  THEN t.name || ' (Back 9)'
        ELSE t.name
      END                    AS tournament_name,
      tr.date                AS round_date,
      ''::text               AS course_nickname,
      rr.gross_total         AS gross_score,
      rr.tee_rating          AS rating,
      rr.tee_slope           AS slope,
      CASE WHEN rr.holes_completed = 18
           THEN ROUND(rr.differential / 2.0, 2)
           ELSE rr.differential
      END                    AS differential_9h,
      GREATEST(1, COALESCE(tr.score_multiplier, 1)) AS mult
    FROM public.tournament_round_results rr
    JOIN public.tournaments t        ON t.id  = rr.tournament_id
    JOIN public.tournament_rounds tr ON tr.id = rr.round_id
    WHERE rr.player_id       = p_player_id
      AND rr.season_id       = v_season_id
      AND rr.holes_completed IN (9, 18)
      AND rr.differential    IS NOT NULL
      AND (t.end_date IS NULL
           OR t.end_date < (now() AT TIME ZONE 'America/New_York')::date)

    UNION ALL

    SELECT
      hs.id                                   AS id,
      'historical'::text                      AS source,
      ('Historical: ' || hs.course_nickname)  AS tournament_name,
      ('2025-01-01'::date - hs.round_number)  AS round_date,
      hs.course_nickname                      AS course_nickname,
      hs.gross_score                          AS gross_score,
      hs.rating                               AS rating,
      hs.slope                                AS slope,
      hs.differential                         AS differential_9h,
      1                                        AS mult
    FROM public.historical_tournament_scores hs
    WHERE hs.player_id  = p_player_id
      AND (hs.season_id = v_season_id OR hs.season_id IS NULL)
      AND hs.differential IS NOT NULL
  ),
  expanded AS (
    SELECT ar.id, ar.source, ar.tournament_name, ar.round_date, ar.course_nickname,
           ar.gross_score, ar.rating, ar.slope, ar.differential_9h
    FROM all_rounds ar
    CROSS JOIN generate_series(1, ar.mult) g
  ),
  window_pool AS (
    SELECT *
      FROM expanded
     ORDER BY round_date DESC, id
     LIMIT CASE WHEN v_last_m IS NOT NULL THEN v_last_m ELSE 2147483647 END
  ),
  window_by_nine AS (
    SELECT id, source, tournament_name, round_date, course_nickname,
           gross_score, rating, slope, differential_9h,
           COUNT(*)::int AS total_copies
    FROM window_pool
    GROUP BY id, source, tournament_name, round_date, course_nickname,
             gross_score, rating, slope, differential_9h
  ),
  used_rows AS (
    SELECT d.tournament_score_id AS id, COUNT(*)::int AS used_count
      FROM public.get_player_tournament_differentials(p_player_id, v_season_id) d
     GROUP BY d.tournament_score_id
  )
  SELECT
    w.id                              AS row_id,
    w.source,
    w.tournament_name,
    w.round_date,
    w.course_nickname,
    w.gross_score,
    w.rating,
    w.slope,
    w.differential_9h,
    (COALESCE(u.used_count, 0) > 0)   AS is_used,
    COALESCE(u.used_count, 0)::int    AS times_counted,
    w.total_copies
  FROM window_by_nine w
  LEFT JOIN used_rows u ON u.id = w.id
  ORDER BY w.round_date DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_handicap_card(uuid, uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 4. get_player_index_breakdown
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_player_index_breakdown(p_player_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_match_index         numeric;
  v_tournament_index    numeric;
  v_season_id           uuid;
  v_season_name         text;
  v_match_weight        numeric;
  v_tournament_weight   numeric;
  v_combined_raw        numeric;
  v_stored_index        numeric;
  v_tournament_source   text;
  v_tournament_count    integer;
  v_real_count          integer;
  v_hist_count          integer;
BEGIN
  v_match_index := public.compute_player_index_from_gross(p_player_id);

  SELECT s.id, s.name, s.handicap_match_weight, s.handicap_tournament_weight
    INTO v_season_id, v_season_name, v_match_weight, v_tournament_weight
    FROM public.seasons s
   WHERE s.is_active = TRUE
   LIMIT 1;

  IF v_season_id IS NOT NULL THEN
    v_tournament_index := public.compute_player_tournament_index(p_player_id, v_season_id);

    SELECT COUNT(*)
      INTO v_real_count
      FROM public.tournament_round_results rr
     WHERE rr.player_id       = p_player_id
       AND rr.season_id       = v_season_id
       AND rr.holes_completed IN (9, 18)
       AND rr.differential    IS NOT NULL;

    SELECT COUNT(*)
      INTO v_hist_count
      FROM public.historical_tournament_scores hs
     WHERE hs.player_id  = p_player_id
       AND (hs.season_id = v_season_id OR hs.season_id IS NULL)
       AND hs.differential IS NOT NULL;

    IF v_real_count > 0 AND v_hist_count > 0 THEN
      v_tournament_source := 'mixed';
      v_tournament_count  := v_real_count + v_hist_count;
    ELSIF v_real_count > 0 THEN
      v_tournament_source := 'real';
      v_tournament_count  := v_real_count;
    ELSIF v_hist_count > 0 THEN
      v_tournament_source := 'historical';
      v_tournament_count  := v_hist_count;
    ELSE
      v_tournament_source := 'none';
      v_tournament_count  := 0;
    END IF;
  ELSE
    v_tournament_source := 'none';
    v_tournament_count  := 0;
  END IF;

  IF v_match_index IS NULL AND v_tournament_index IS NULL THEN
    v_combined_raw := NULL;
  ELSIF v_tournament_index IS NULL THEN
    v_combined_raw := v_match_index;
  ELSIF v_match_index IS NULL THEN
    v_combined_raw := v_tournament_index;
  ELSE
    v_combined_raw := ROUND(
      v_match_index      * COALESCE(v_match_weight,      0.660)
    + v_tournament_index * COALESCE(v_tournament_weight, 0.340),
      1
    );
  END IF;

  SELECT p.index INTO v_stored_index
    FROM public.players p
   WHERE p.id = p_player_id;

  RETURN jsonb_build_object(
    'match_index',        v_match_index,
    'tournament_index',   v_tournament_index,
    'tournament_source',  v_tournament_source,
    'tournament_count',   v_tournament_count,
    'match_weight',       COALESCE(v_match_weight, 0.660),
    'tournament_weight',  COALESCE(v_tournament_weight, 0.340),
    'combined_raw',       v_combined_raw,
    'stored_index',       v_stored_index,
    'season_id',          v_season_id,
    'season_name',        v_season_name
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_index_breakdown(uuid) TO authenticated;
