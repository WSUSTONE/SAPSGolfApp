-- =============================================================================
-- Tournament index readers — accept both 9h and 18h differentials
--
-- Companion to 20260619_tournament_index_pipeline_fix.sql. Once the trigger
-- starts writing differentials for both 9h and 18h tournament rounds, the
-- readers need to:
--   * include rows where holes_completed ∈ (9, 18)
--   * halve 18h differentials into a 9h-equivalent for blending with the
--     match-play 9h index
--   * keep one card row per round (no front/back split — the user opted
--     out of that)
--
-- All three functions previously only matched holes_completed = 9.
-- =============================================================================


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
  SELECT s.handicap_tournament_last_m,
         COALESCE(s.handicap_tournament_best_n, 8)
    INTO v_last_m, v_best_n
    FROM public.seasons s
   WHERE s.id = p_season_id;

  IF v_best_n IS NULL THEN v_best_n := 8; END IF;

  -- "Real" path: any complete round with a non-null differential, 9h or 18h.
  SELECT COUNT(*)
    INTO v_real_count
    FROM public.tournament_round_results rr
   WHERE rr.player_id     = p_player_id
     AND rr.season_id     = p_season_id
     AND rr.holes_completed IN (9, 18)
     AND rr.differential  IS NOT NULL;

  IF v_real_count > 0 THEN
    RETURN QUERY
    WITH raw AS (
      SELECT
        rr.id                AS tournament_score_id,
        t.name               AS tournament_name,
        tr.date              AS round_date,
        rr.gross_total       AS gross_total,
        rr.tee_rating        AS rating,
        rr.tee_slope         AS slope,
        -- Normalised pair: every row carries both a 9h-eq and an 18h diff
        -- so the averaging step (compute_player_tournament_index) can rely
        -- on differential_9h_eq regardless of round length.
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
      WHERE rr.player_id     = p_player_id
        AND rr.season_id     = p_season_id
        AND rr.holes_completed IN (9, 18)
        AND rr.differential  IS NOT NULL
      ORDER BY tr.date DESC
    ),
    last_m_pool AS (
      SELECT *
        FROM raw
       LIMIT CASE WHEN v_last_m IS NOT NULL THEN v_last_m ELSE 2147483647 END
    ),
    best_n_pool AS (
      SELECT *
        FROM last_m_pool lm
       ORDER BY lm.diff_9h_eq ASC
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
      b.diff_9h_eq  AS differential_9h_eq
    FROM best_n_pool b;

  ELSE
    -- Historical fallback (always 9h, as in 20260328).
    RETURN QUERY
    WITH raw AS (
      SELECT
        hs.id                                  AS tournament_score_id,
        ('Historical: ' || hs.course_nickname) AS tournament_name,
        ('2025-01-01'::date - hs.round_number) AS round_date,
        hs.gross_score                         AS gross_total,
        hs.rating                              AS rating,
        hs.slope                               AS slope,
        hs.differential                        AS raw_diff
      FROM public.historical_tournament_scores hs
      WHERE hs.player_id = p_player_id
        AND (hs.season_id = p_season_id OR hs.season_id IS NULL)
        AND hs.differential IS NOT NULL
      ORDER BY hs.round_number ASC
    ),
    last_m_pool AS (
      SELECT *
        FROM raw
       LIMIT CASE WHEN v_last_m IS NOT NULL THEN v_last_m ELSE 2147483647 END
    ),
    best_n_pool AS (
      SELECT *
        FROM last_m_pool lm
       ORDER BY lm.raw_diff ASC
       LIMIT v_best_n
    )
    SELECT
      b.tournament_score_id,
      b.tournament_name,
      b.round_date,
      b.gross_total,
      b.rating,
      b.slope,
      ROUND(b.raw_diff * 2.0, 2) AS differential_18h,
      b.raw_diff                  AS differential_9h_eq
    FROM best_n_pool b;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_differentials(uuid, uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. get_player_tournament_handicap_card
--    Card display — one row per round. differential_9h is the 9h-equivalent
--    value used in the average, so a single column scales cleanly whether
--    the round was 9h or 18h.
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
  is_used            boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season_id uuid;
BEGIN
  IF p_season_id IS NOT NULL THEN
    v_season_id := p_season_id;
  ELSE
    SELECT s.id INTO v_season_id
      FROM public.seasons s
     WHERE s.is_active = TRUE
     LIMIT 1;
  END IF;

  IF v_season_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH used_rows AS (
    SELECT d.tournament_score_id AS id
      FROM public.get_player_tournament_differentials(p_player_id, v_season_id) d
  ),
  real_check AS (
    SELECT COUNT(*) AS cnt
      FROM public.tournament_round_results rr
     WHERE rr.player_id     = p_player_id
       AND rr.season_id     = v_season_id
       AND rr.holes_completed IN (9, 18)
       AND rr.differential  IS NOT NULL
  ),
  all_rows AS (
    -- Real path. differential_9h is the value used in the average; for
    -- 18h rounds we halve so a single column compares fairly across lengths.
    SELECT
      rr.id                  AS row_id,
      'real'::text           AS source,
      t.name                 AS tournament_name,
      tr.date                AS round_date,
      ''::text               AS course_nickname,
      rr.gross_total         AS gross_score,
      rr.tee_rating          AS rating,
      rr.tee_slope           AS slope,
      CASE WHEN rr.holes_completed = 18
           THEN ROUND(rr.differential / 2.0, 2)
           ELSE rr.differential
      END                    AS differential_9h
    FROM public.tournament_round_results rr
    JOIN public.tournaments t        ON t.id  = rr.tournament_id
    JOIN public.tournament_rounds tr ON tr.id = rr.round_id
    WHERE rr.player_id     = p_player_id
      AND rr.season_id     = v_season_id
      AND rr.holes_completed IN (9, 18)
      AND rr.differential  IS NOT NULL
      AND (SELECT cnt FROM real_check) > 0

    UNION ALL

    -- Historical fallback (9h only)
    SELECT
      hs.id                                   AS row_id,
      'historical'::text                      AS source,
      ('Historical: ' || hs.course_nickname)  AS tournament_name,
      ('2025-01-01'::date - hs.round_number)  AS round_date,
      hs.course_nickname                      AS course_nickname,
      hs.gross_score                          AS gross_score,
      hs.rating                               AS rating,
      hs.slope                                AS slope,
      hs.differential                         AS differential_9h
    FROM public.historical_tournament_scores hs
    WHERE hs.player_id = p_player_id
      AND (hs.season_id = v_season_id OR hs.season_id IS NULL)
      AND hs.differential IS NOT NULL
      AND (SELECT cnt FROM real_check) = 0
  )
  SELECT
    a.row_id,
    a.source,
    a.tournament_name,
    a.round_date,
    a.course_nickname,
    a.gross_score,
    a.rating,
    a.slope,
    a.differential_9h,
    EXISTS (SELECT 1 FROM used_rows u WHERE u.id = a.row_id) AS is_used
  FROM all_rows a
  ORDER BY a.round_date DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_handicap_card(uuid, uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. get_player_index_breakdown
--    Source classification — "real" counts any complete 9h or 18h round.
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
     WHERE rr.player_id     = p_player_id
       AND rr.season_id     = v_season_id
       AND rr.holes_completed IN (9, 18)
       AND rr.differential  IS NOT NULL;

    IF v_real_count > 0 THEN
      v_tournament_source := 'real';
      v_tournament_count  := v_real_count;
    ELSE
      SELECT COUNT(*)
        INTO v_hist_count
        FROM public.historical_tournament_scores hs
       WHERE hs.player_id = p_player_id
         AND (hs.season_id = v_season_id OR hs.season_id IS NULL)
         AND hs.differential IS NOT NULL;

      IF v_hist_count > 0 THEN
        v_tournament_source := 'historical';
        v_tournament_count  := v_hist_count;
      ELSE
        v_tournament_source := 'none';
        v_tournament_count  := 0;
      END IF;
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
    'season_name'  ,      v_season_name
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_index_breakdown(uuid) TO authenticated;
