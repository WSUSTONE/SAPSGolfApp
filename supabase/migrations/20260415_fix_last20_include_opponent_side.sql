-- =============================================================================
-- Fix get_player_last_20_gross to include opponent-side match scores
-- Date: 2026-04-15
--
-- Problem:
--   After the refactor to the single-row-per-pair player_matches model, each
--   match has one row with player_id = "player" and opponent_id = "opponent".
--   get_player_last_20_gross only queried WHERE pm.player_id = p_player_id.
--   Players who appear as opponent_id in all (or most) of their matches get
--   zero differentials from live match data.
--
--   Consequence: new players (no historical_scorecards imports) show
--   match_index = N/A in the Index Breakdown because
--   compute_player_index_from_gross returns NULL.
--
-- Fix:
--   UNION ALL a second branch:
--     WHERE pm.opponent_id = p_player_id AND pm.opponent_gross_score IS NOT NULL
--   Uses COALESCE(pm.opponent_tee_id, pm.player_tee_id) for the tee lookup.
--
-- Also update the trg_update_index_on_gross_set trigger function to call
-- update_player_index_combined (the combined match+tournament function) for
-- both player_id and opponent_id. Earlier migrations may have left it pointing
-- at the deprecated update_player_index_from_gross.
-- =============================================================================


-- =============================================================================
-- 1. get_player_last_20_gross — include opponent-side rows
-- =============================================================================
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
  -- Player-side: this player is listed as player_id (original behaviour)
  SELECT
    pm.id                     AS match_id,
    m.date                    AS round_date,
    m.course_id               AS course_id,
    c.name                    AS course_name,
    pm.player_tee_id          AS tee_id,
    t.name                    AS tee_name,
    pm.nine_played            AS nine_played,
    pm.gross_score            AS gross_total
  FROM public.player_matches pm
  JOIN public.matches m   ON m.id = pm.match_id
  JOIN public.courses c   ON c.id = m.course_id
  LEFT JOIN public.tees t ON t.id = pm.player_tee_id
  WHERE pm.player_id   = p_player_id
    AND pm.gross_score IS NOT NULL

  UNION ALL

  -- Opponent-side: single-row-per-pair model stores opponent score here
  SELECT
    pm.id                                          AS match_id,
    m.date                                         AS round_date,
    m.course_id                                    AS course_id,
    c.name                                         AS course_name,
    COALESCE(pm.opponent_tee_id, pm.player_tee_id) AS tee_id,
    t.name                                         AS tee_name,
    pm.nine_played                                 AS nine_played,
    pm.opponent_gross_score                        AS gross_total
  FROM public.player_matches pm
  JOIN public.matches m   ON m.id = pm.match_id
  JOIN public.courses c   ON c.id = m.course_id
  LEFT JOIN public.tees t ON t.id = COALESCE(pm.opponent_tee_id, pm.player_tee_id)
  WHERE pm.opponent_id          = p_player_id
    AND pm.opponent_gross_score IS NOT NULL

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
  FROM public.historical_scorecards hs
  JOIN public.courses c   ON c.id = hs.course_id
  LEFT JOIN public.tees t ON t.id = hs.tee_id
  WHERE hs.player_id = p_player_id

  ORDER BY 2 DESC
  LIMIT 20;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_last_20_gross(uuid) TO authenticated;


-- =============================================================================
-- 2. Fix the trigger function to call update_player_index_combined (not the
--    deprecated update_player_index_from_gross).  Also fires on opponent_id.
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
    PERFORM public.update_player_index_combined(NEW.player_id);
  END IF;

  -- Fire when the opponent's gross_score is newly populated (NULL → NOT NULL)
  -- (single-row-per-pair: opponent score lives in opponent_gross_score)
  IF OLD.opponent_gross_score IS NULL AND NEW.opponent_gross_score IS NOT NULL THEN
    IF NEW.opponent_id IS NOT NULL THEN
      PERFORM public.update_player_index_combined(NEW.opponent_id);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Recreate the trigger (it was already defined; replace with updated function)
DROP TRIGGER IF EXISTS trigger_update_player_index_on_gross ON public.player_matches;
CREATE TRIGGER trigger_update_player_index_on_gross
  AFTER UPDATE ON public.player_matches
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_update_index_on_gross_set();


-- =============================================================================
-- 3. Backfill: recalculate index for every active player so that anyone who
--    only had opponent-side scores (and thus got NULL match_index) is updated.
--    Non-blocking: runs update_player_index_combined for each active player.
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
