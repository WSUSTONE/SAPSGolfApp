-- =============================================================================
-- Use adjusted_gross_score in the handicap calculation pipeline
-- Date: 2026-04-15
--
-- Background:
--   player_matches has adjusted_gross_score / opponent_adjusted_gross_score
--   columns holding the WHS-style capped score for each player.
--   historical_scorecards has the same column; imported rows already had the
--   adjusted value stored as gross_score, so adjusted_gross_score is NULL for
--   those rows — COALESCE falls back to gross_score correctly.
--
-- Key rules:
--   • adjusted != gross  → score was capped; use adjusted for the differential
--   • adjusted == gross  → no cap was applied; gross is used as-is
--   • adjusted IS NULL   → match incomplete or both players absent;
--                          COALESCE falls back to gross_score
--   • A round is excluded from the handicap pool when EITHER player was absent:
--       - player_absent = TRUE   → that player didn't show up
--       - opponent_absent = TRUE → other player didn't show up; the walkover
--         winner didn't compete against anyone, so the round doesn't count
--
-- Changes:
--   1. get_player_last_20_gross      — add adjusted_gross_total column;
--                                      exclude rounds where either player absent
--   2. get_player_9h_differentials   — use COALESCE(adjusted, gross) in the
--                                      differential formula; pass through
--                                      adjusted_gross_total for display
--   3. get_player_handicap_card      — expose adjusted_gross_total
--   4. trg_update_index_on_gross_set — call update_adjusted_gross_scores(id)
--                                      BEFORE the index recalculation
-- =============================================================================


-- =============================================================================
-- 1. get_player_last_20_gross — add adjusted_gross_total, filter absent rounds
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
  adjusted_gross_total integer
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
    pm.adjusted_gross_score                                    AS adjusted_gross_total
  FROM public.player_matches pm
  JOIN public.matches m   ON m.id = pm.match_id
  JOIN public.courses c   ON c.id = m.course_id
  LEFT JOIN public.tees t ON t.id = pm.player_tee_id
  WHERE pm.player_id       = p_player_id
    AND pm.gross_score     IS NOT NULL
    AND pm.player_absent   = FALSE   -- player didn't show up
    AND pm.opponent_absent = FALSE   -- opponent didn't show up (walkover win)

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
    pm.opponent_adjusted_gross_score                           AS adjusted_gross_total
  FROM public.player_matches pm
  JOIN public.matches m   ON m.id = pm.match_id
  JOIN public.courses c   ON c.id = m.course_id
  LEFT JOIN public.tees t ON t.id = COALESCE(pm.opponent_tee_id, pm.player_tee_id)
  WHERE pm.opponent_id       = p_player_id
    AND pm.opponent_gross_score IS NOT NULL
    AND pm.opponent_absent   = FALSE   -- player (as opponent) didn't show up
    AND pm.player_absent     = FALSE   -- the other side didn't show up (walkover)

  UNION ALL

  -- Historical scorecard records (imported past-season data).
  -- adjusted_gross_score is NULL for most historical rows because the loader
  -- already stored the adjusted value in gross_score directly.
  SELECT
    hs.id                                                      AS match_id,
    hs.round_date                                              AS round_date,
    hs.course_id                                               AS course_id,
    c.name                                                     AS course_name,
    hs.tee_id                                                  AS tee_id,
    t.name                                                     AS tee_name,
    hs.nine_played                                             AS nine_played,
    hs.gross_score                                             AS gross_total,
    hs.adjusted_gross_score                                    AS adjusted_gross_total
  FROM public.historical_scorecards hs
  JOIN public.courses c   ON c.id = hs.course_id
  LEFT JOIN public.tees t ON t.id = hs.tee_id
  WHERE hs.player_id = p_player_id

  ORDER BY 2 DESC
  LIMIT 20;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_last_20_gross(uuid) TO authenticated;


-- =============================================================================
-- 2. get_player_9h_differentials
--    • adjusted_gross_total passed through for handicap card display
--    • Differential uses COALESCE(adjusted_gross_total, gross_total):
--        - adjusted set and != gross → capped score used
--        - adjusted set and == gross → same value, no effect
--        - adjusted IS NULL         → falls back to gross_total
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
  differential         numeric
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
    END                                AS differential
  FROM public.get_player_last_20_gross(p_player_id) r
  LEFT JOIN public.tees t ON t.id = r.tee_id;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_9h_differentials(uuid) TO authenticated;


-- =============================================================================
-- 3. get_player_handicap_card — expose adjusted_gross_total for UI display
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_player_handicap_card(p_player_id uuid)
RETURNS TABLE(
  round_date           date,
  course_name          text,
  tee_name             text,
  nine_played          text,
  gross_total          integer,
  adjusted_gross_total integer,
  differential         numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    d.round_date,
    d.course_name,
    d.tee_name,
    d.nine_played,
    d.gross_total,
    d.adjusted_gross_total,
    d.differential
  FROM public.get_player_9h_differentials(p_player_id) d
  ORDER BY d.round_date DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_handicap_card(uuid) TO authenticated;


-- =============================================================================
-- 4. trg_update_index_on_gross_set
--    Call update_adjusted_gross_scores(NEW.id) BEFORE the index recalculation
--    so the adjusted column is populated first.
--    update_adjusted_gross_scores only touches adjusted_gross_score (not
--    gross_score), so the trigger does NOT re-fire recursively.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.trg_update_index_on_gross_set()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Fire when the player's gross_score is newly populated (NULL → NOT NULL)
  IF OLD.gross_score IS NULL AND NEW.gross_score IS NOT NULL THEN
    PERFORM public.update_adjusted_gross_scores(NEW.id);
    PERFORM public.update_player_index_combined(NEW.player_id);
  END IF;

  -- Fire when the opponent's gross_score is newly populated (NULL → NOT NULL)
  IF OLD.opponent_gross_score IS NULL AND NEW.opponent_gross_score IS NOT NULL THEN
    IF NEW.opponent_id IS NOT NULL THEN
      PERFORM public.update_adjusted_gross_scores(NEW.id);
      PERFORM public.update_player_index_combined(NEW.opponent_id);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_update_player_index_on_gross ON public.player_matches;
CREATE TRIGGER trigger_update_player_index_on_gross
  AFTER UPDATE ON public.player_matches
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_update_index_on_gross_set();


-- =============================================================================
-- 5. Backfill: recalculate indexes for all active players so anyone whose
--    index included absent-round scores gets corrected.
-- =============================================================================
DO $$
DECLARE
  v_player RECORD;
BEGIN
  FOR v_player IN
    SELECT id FROM public.players WHERE is_active = TRUE
  LOOP
    PERFORM public.update_player_index_combined(v_player.id);
  END LOOP;
END;
$$;
