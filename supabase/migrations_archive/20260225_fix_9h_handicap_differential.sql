-- Migration: Fix 9-hole handicap differential calculation
-- Date: 2026-02-25
--
-- Problems fixed:
--   1. get_player_last_20_gross did not return nine_played, so the differential
--      function had no way to know which nine was played.
--   2. get_player_9h_differentials used tees.rating / 2.0 (half of 18-hole rating)
--      and tees.slope (18-hole slope) instead of the dedicated per-nine columns
--      (front_nine_rating/slope or back_nine_rating/slope) that already exist on tees.
--      Using the 18-hole columns only approximates the correct value and produces
--      the wrong differential when front and back nines have different ratings/slopes.
--   3. get_player_handicap_card did not expose nine_played in its result set.
--   4. No automatic trigger called update_player_index_from_gross after a match
--      completed — index updates only happened when admins manually triggered them.
--
-- Correct 9-hole WHS differential formula:
--   differential = (gross_score - nine_rating) * 113 / nine_slope
--   where nine_rating and nine_slope come from the matching nine column on tees
--   (front_nine_rating/front_nine_slope or back_nine_rating/back_nine_slope).
--   No division by 2 is needed because nine_rating and nine_slope are already
--   9-hole values.  The 0.96 excellence factor is applied later in
--   compute_player_index_from_gross, which is correct and unchanged.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. get_player_last_20_gross  — add nine_played to the result set
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_player_last_20_gross(p_player_id uuid)
RETURNS TABLE(
  match_id      uuid,
  round_date    date,
  course_id     uuid,
  course_name   text,
  tee_id        uuid,
  tee_name      text,
  nine_played   text,
  gross_total   integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  -- Live match scores from current and past seasons
  SELECT
    pm.id                     AS match_id,
    m.date                    AS round_date,
    m.course_id               AS course_id,
    c.name                    AS course_name,
    pm.player_tee_id          AS tee_id,
    t.name                    AS tee_name,
    pm.nine_played            AS nine_played,
    pm.gross_score            AS gross_total
  FROM player_matches pm
  JOIN matches m   ON m.id = pm.match_id
  JOIN courses c   ON c.id = m.course_id
  LEFT JOIN tees t ON t.id = pm.player_tee_id
  WHERE pm.player_id   = p_player_id
    AND pm.gross_score IS NOT NULL

  UNION ALL

  -- Historical scorecard records (imported past-season data)
  SELECT
    hs.id                     AS match_id,
    hs.round_date             AS round_date,
    hs.course_id              AS course_id,
    c.name                    AS course_name,
    hs.tee_id                 AS tee_id,
    t.name                    AS tee_name,
    hs.nine_played            AS nine_played,
    hs.gross_score            AS gross_total
  FROM historical_scorecards hs
  JOIN courses c   ON c.id = hs.course_id
  LEFT JOIN tees t ON t.id = hs.tee_id
  WHERE hs.player_id = p_player_id

  ORDER BY 2 DESC
  LIMIT 20;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_last_20_gross(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. get_player_9h_differentials  — use correct per-nine rating/slope columns
-- ─────────────────────────────────────────────────────────────────────────────
-- Logic:
--   • If nine_played = 'front'  → use t.front_nine_rating / t.front_nine_slope
--   • If nine_played = 'back'   → use t.back_nine_rating  / t.back_nine_slope
--   • Fall back to t.rating/2.0 / t.slope if the per-nine columns are NULL
--     (preserves behaviour for legacy tee records without nine data).
--   • Differential is NULL when slope <= 0 or rating is NULL.
CREATE OR REPLACE FUNCTION public.get_player_9h_differentials(p_player_id uuid)
RETURNS TABLE(
  match_id     uuid,
  round_date   date,
  course_name  text,
  tee_name     text,
  nine_played  text,
  gross_total  integer,
  rating       numeric,
  slope        integer,
  differential numeric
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
    -- Resolved 9-hole rating
    CASE
      WHEN r.nine_played = 'front' AND t.front_nine_rating IS NOT NULL
        THEN t.front_nine_rating
      WHEN r.nine_played = 'back'  AND t.back_nine_rating  IS NOT NULL
        THEN t.back_nine_rating
      ELSE ROUND(t.rating / 2.0, 1)   -- legacy fallback
    END                              AS rating,
    -- Resolved 9-hole slope
    CASE
      WHEN r.nine_played = 'front' AND t.front_nine_slope IS NOT NULL
        THEN t.front_nine_slope
      WHEN r.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL
        THEN t.back_nine_slope
      ELSE t.slope                    -- legacy fallback (18-hole slope)
    END                              AS slope,
    -- Differential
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
          r.gross_total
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
    END                              AS differential
  FROM public.get_player_last_20_gross(p_player_id) r
  LEFT JOIN tees t ON t.id = r.tee_id;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_9h_differentials(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. get_player_handicap_card  — expose nine_played in result
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_player_handicap_card(p_player_id uuid)
RETURNS TABLE(
  round_date   date,
  course_name  text,
  tee_name     text,
  nine_played  text,
  gross_total  integer,
  differential numeric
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
    d.differential
  FROM public.get_player_9h_differentials(p_player_id) d
  ORDER BY d.round_date DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_handicap_card(uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Auto-update player index when a match is completed
--    Fires AFTER UPDATE on player_matches when gross_score transitions
--    from NULL → NOT NULL (i.e., the moment complete_match writes the score).
--    Calls update_player_index_from_gross for BOTH player_id and opponent_id
--    so both players' indexes are refreshed from the same event.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.trg_update_index_on_gross_set()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only act when gross_score is newly populated (NULL → NOT NULL)
  IF OLD.gross_score IS NULL AND NEW.gross_score IS NOT NULL THEN
    -- Update the primary player's index
    PERFORM public.update_player_index_from_gross(NEW.player_id);

    -- Update the opponent's index if we can identify their player_matches row
    -- (opponent_id on player_matches is the opponent's players.id)
    IF NEW.opponent_id IS NOT NULL THEN
      PERFORM public.update_player_index_from_gross(NEW.opponent_id);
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
