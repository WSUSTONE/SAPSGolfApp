-- Migration: Player index breakdown + tournament handicap card
-- Date: 2026-03-03
--
-- Adds:
--   1. get_player_index_breakdown(player_id) — returns the sub-components of
--      the combined handicap index (match index, tournament index, weights,
--      tournament data source) so the admin UI can visualize what's driving
--      each player's index.
--   2. get_player_tournament_handicap_card(player_id) — returns each tournament
--      differential row (real or historical) for display alongside the existing
--      match-play handicap card.

-- =============================================================================
-- 1. get_player_index_breakdown
-- =============================================================================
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
  v_tournament_source   text;   -- 'real', 'historical', or 'none'
  v_tournament_count    integer;
  v_real_count          integer;
  v_hist_count          integer;
BEGIN
  -- 1. Match-play index (lowest 8 of last 20 × 0.96)
  v_match_index := public.compute_player_index_from_gross(p_player_id);

  -- 2. Active season + weights
  SELECT s.id,
         s.name,
         s.handicap_match_weight,
         s.handicap_tournament_weight
    INTO v_season_id,
         v_season_name,
         v_match_weight,
         v_tournament_weight
    FROM public.seasons s
   WHERE s.is_active = TRUE
   LIMIT 1;

  -- 3. Tournament index
  IF v_season_id IS NOT NULL THEN
    v_tournament_index := public.compute_player_tournament_index(p_player_id, v_season_id);

    -- Determine source: check real tournament data first
    SELECT COUNT(*)
      INTO v_real_count
      FROM public.tournament_round_results rr
     WHERE rr.player_id       = p_player_id
       AND rr.season_id       = v_season_id
       AND rr.holes_completed = 18
       AND rr.differential    IS NOT NULL;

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

  -- 4. Combined raw (mirrors update_player_index_combined logic)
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

  -- 5. Current stored index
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


-- =============================================================================
-- 2. get_player_tournament_handicap_card
--    Returns each tournament differential row used in the tournament index,
--    including a source column ('real' or 'historical') and whether the row
--    is in the "used" pool (best N of last M).
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_player_tournament_handicap_card(
  p_player_id uuid,
  p_season_id uuid DEFAULT NULL
)
RETURNS TABLE(
  row_id             uuid,
  source             text,        -- 'real' or 'historical'
  tournament_name    text,
  round_date         date,
  course_nickname    text,
  gross_score        integer,
  rating             numeric,
  slope              integer,
  differential_9h    numeric,
  is_used            boolean      -- true if this row is in the best-N pool
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season_id uuid;
BEGIN
  -- Resolve season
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

  -- The "used" rows are exactly what get_player_tournament_differentials returns
  RETURN QUERY
  WITH used_rows AS (
    SELECT d.tournament_score_id AS id
      FROM public.get_player_tournament_differentials(p_player_id, v_season_id) d
  ),
  real_check AS (
    SELECT COUNT(*) AS cnt
      FROM public.tournament_round_results rr
     WHERE rr.player_id       = p_player_id
       AND rr.season_id       = v_season_id
       AND rr.holes_completed = 18
       AND rr.differential    IS NOT NULL
  ),
  all_rows AS (
    -- Real tournament data
    SELECT
      rr.id                        AS row_id,
      'real'::text                 AS source,
      t.name                       AS tournament_name,
      tr.date                      AS round_date,
      ''::text                     AS course_nickname,
      rr.gross_total               AS gross_score,
      rr.tee_rating                AS rating,
      rr.tee_slope                 AS slope,
      ROUND(rr.differential / 2.0, 2) AS differential_9h
    FROM public.tournament_round_results rr
    JOIN public.tournaments t       ON t.id  = rr.tournament_id
    JOIN public.tournament_rounds tr ON tr.id = rr.round_id
    WHERE rr.player_id       = p_player_id
      AND rr.season_id       = v_season_id
      AND rr.holes_completed = 18
      AND rr.differential    IS NOT NULL
      AND (SELECT cnt FROM real_check) > 0

    UNION ALL

    -- Historical fallback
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
  ORDER BY a.differential_9h ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_handicap_card(uuid, uuid) TO authenticated;
