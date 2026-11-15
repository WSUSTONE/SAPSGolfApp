-- =============================================================================
-- Fix get_player_tournament_handicap_card to return rows in chronological order
-- (newest→oldest) instead of sorted by differential, so users can see which
-- historical score will be replaced as new tournament data comes in.
--
-- For historical scores: round 1 (newest) → round 20 (oldest)
-- For real tournament data: most recent tournament date → oldest
--
-- The best 8 are still highlighted via is_used column, but they remain in
-- their chronological position.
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
  ORDER BY a.round_date DESC;  -- Chronological order: newest → oldest
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_handicap_card(uuid, uuid) TO authenticated;
