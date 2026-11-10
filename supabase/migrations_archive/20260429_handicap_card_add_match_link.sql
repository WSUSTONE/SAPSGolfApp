-- Migration: Expose match_id and is_historical through the handicap card RPC chain
-- Date: 2026-04-29
--
-- Enables the UI to link each handicap card tile back to its source match.
-- is_historical = TRUE for imported past-season data (historical_scorecards table);
-- those rows have no /matchDetails page so the UI skips the link for them.

-- =============================================================================
-- 1. get_player_last_20_gross — add is_historical flag
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_player_last_20_gross(p_player_id uuid)
RETURNS TABLE(
  match_id             uuid,
  round_date           date,
  course_id            uuid,
  course_name          text,
  tee_id               uuid,
  tee_name             text,
  nine_played          text,
  gross_total          integer,
  adjusted_gross_total integer,
  is_historical        boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  -- Player-side: this player is listed as player_id
  SELECT
    pm.id                                                      AS match_id,
    m.date                                                     AS round_date,
    m.course_id                                                AS course_id,
    c.name                                                     AS course_name,
    pm.player_tee_id                                           AS tee_id,
    t.name                                                     AS tee_name,
    pm.nine_played                                             AS nine_played,
    pm.gross_score                                             AS gross_total,
    pm.adjusted_gross_score                                    AS adjusted_gross_total,
    FALSE                                                      AS is_historical
  FROM public.player_matches pm
  JOIN public.matches m   ON m.id = pm.match_id
  JOIN public.courses c   ON c.id = m.course_id
  LEFT JOIN public.tees t ON t.id = pm.player_tee_id
  WHERE pm.player_id       = p_player_id
    AND pm.gross_score     IS NOT NULL
    AND pm.player_absent   = FALSE
    AND pm.opponent_absent = FALSE

  UNION ALL

  -- Opponent-side: single-row-per-pair model stores opponent score here
  SELECT
    pm.id                                                      AS match_id,
    m.date                                                     AS round_date,
    m.course_id                                                AS course_id,
    c.name                                                     AS course_name,
    COALESCE(pm.opponent_tee_id, pm.player_tee_id)             AS tee_id,
    t.name                                                     AS tee_name,
    pm.nine_played                                             AS nine_played,
    pm.opponent_gross_score                                    AS gross_total,
    pm.opponent_adjusted_gross_score                           AS adjusted_gross_total,
    FALSE                                                      AS is_historical
  FROM public.player_matches pm
  JOIN public.matches m   ON m.id = pm.match_id
  JOIN public.courses c   ON c.id = m.course_id
  LEFT JOIN public.tees t ON t.id = COALESCE(pm.opponent_tee_id, pm.player_tee_id)
  WHERE pm.opponent_id         = p_player_id
    AND pm.opponent_gross_score IS NOT NULL
    AND pm.opponent_absent     = FALSE
    AND pm.player_absent       = FALSE

  UNION ALL

  -- Historical scorecard records (imported past-season data)
  SELECT
    hs.id                                                      AS match_id,
    hs.round_date                                              AS round_date,
    hs.course_id                                               AS course_id,
    c.name                                                     AS course_name,
    hs.tee_id                                                  AS tee_id,
    t.name                                                     AS tee_name,
    hs.nine_played                                             AS nine_played,
    hs.gross_score                                             AS gross_total,
    hs.adjusted_gross_score                                    AS adjusted_gross_total,
    TRUE                                                       AS is_historical
  FROM public.historical_scorecards hs
  JOIN public.courses c   ON c.id = hs.course_id
  LEFT JOIN public.tees t ON t.id = hs.tee_id
  WHERE hs.player_id = p_player_id

  ORDER BY 2 DESC
  LIMIT 20;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_last_20_gross(uuid) TO authenticated;


-- =============================================================================
-- 2. get_player_9h_differentials — pass through is_historical
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_player_9h_differentials(p_player_id uuid)
RETURNS TABLE(
  match_id             uuid,
  round_date           date,
  course_name          text,
  tee_name             text,
  nine_played          text,
  gross_total          integer,
  adjusted_gross_total integer,
  rating               numeric,
  slope                integer,
  differential         numeric,
  is_historical        boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    r.match_id,
    r.round_date,
    r.course_name,
    r.tee_name,
    r.nine_played,
    r.gross_total,
    r.adjusted_gross_total,
    -- Resolved 9-hole rating
    CASE
      WHEN r.nine_played = 'front' AND t.front_nine_rating IS NOT NULL
        THEN t.front_nine_rating
      WHEN r.nine_played = 'back'  AND t.back_nine_rating  IS NOT NULL
        THEN t.back_nine_rating
      ELSE ROUND(t.rating / 2.0, 1)
    END                                AS rating,
    -- Resolved 9-hole slope
    CASE
      WHEN r.nine_played = 'front' AND t.front_nine_slope IS NOT NULL
        THEN t.front_nine_slope
      WHEN r.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL
        THEN t.back_nine_slope
      ELSE t.slope
    END                                AS slope,
    -- Differential: COALESCE uses adjusted when present, raw gross otherwise
    CASE
      WHEN t.id IS NULL THEN NULL
      WHEN (
        CASE
          WHEN r.nine_played = 'front' AND t.front_nine_slope IS NOT NULL THEN t.front_nine_slope
          WHEN r.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL THEN t.back_nine_slope
          ELSE t.slope
        END
      ) <= 0 THEN NULL
      ELSE ROUND(
        (
          COALESCE(r.adjusted_gross_total, r.gross_total)
          - CASE
              WHEN r.nine_played = 'front' AND t.front_nine_rating IS NOT NULL THEN t.front_nine_rating
              WHEN r.nine_played = 'back'  AND t.back_nine_rating  IS NOT NULL THEN t.back_nine_rating
              ELSE ROUND(t.rating / 2.0, 1)
            END
        )
        * 113.0
        / CASE
            WHEN r.nine_played = 'front' AND t.front_nine_slope IS NOT NULL THEN t.front_nine_slope
            WHEN r.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL THEN t.back_nine_slope
            ELSE t.slope
          END,
        2
      )
    END                                AS differential,
    r.is_historical
  FROM public.get_player_last_20_gross(p_player_id) r
  LEFT JOIN public.tees t ON t.id = r.tee_id;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_9h_differentials(uuid) TO authenticated;


-- =============================================================================
-- 3. get_player_handicap_card — expose match_id, course_id and is_historical
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_player_handicap_card(p_player_id uuid)
RETURNS TABLE(
  match_id             uuid,
  course_id            uuid,
  tee_id               uuid,
  round_date           date,
  course_name          text,
  tee_name             text,
  nine_played          text,
  gross_total          integer,
  adjusted_gross_total integer,
  differential         numeric,
  is_historical        boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    d.match_id,
    r.course_id,
    r.tee_id,
    d.round_date,
    d.course_name,
    d.tee_name,
    d.nine_played,
    d.gross_total,
    d.adjusted_gross_total,
    d.differential,
    d.is_historical
  FROM public.get_player_9h_differentials(p_player_id) d
  JOIN public.get_player_last_20_gross(p_player_id) r ON r.match_id = d.match_id
  ORDER BY d.round_date DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_handicap_card(uuid) TO authenticated;
