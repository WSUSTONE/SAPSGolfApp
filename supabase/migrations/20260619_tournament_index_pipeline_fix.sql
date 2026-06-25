-- =============================================================================
-- Tournament index pipeline — repair + per-round exclude flag
--
-- Background (see audit summary in chat):
--   The pre-fix trigger trg_upsert_tournament_round_result only emitted a
--   differential for `v_holes_completed = 18`, summed `tournament_scores.score`
--   (the per-hole column), and ignored summary writers that store the round in
--   `gross_score` + `hole_scores` jsonb. Meanwhile the readers
--   (get_player_tournament_differentials, …) were patched in 20260328 to look
--   for `holes_completed = 9` because all league tournaments are 9h. Net effect:
--   no modern tournament round ever produced a differential, and the readers
--   silently fell back to `historical_tournament_scores`.
--
--   Also: tournaments.exclude_from_index existed but was never consulted; there
--   was no per-round opt-out.
--
-- This migration:
--   1. Adds tournament_rounds.exclude_from_index.
--   2. Rewrites trg_upsert_tournament_round_result to:
--      a) Recognise both per-hole (`hole_number`, `score`) and summary
--         (`gross_score`, `hole_scores` jsonb) tournament_scores rows.
--      b) Use the player's per-tournament tee (`tournament_players.tee_id`)
--         when present, falling back to season preferences and Blue.
--      c) Pick 9h vs 18h tee ratings based on `tournament_rounds.num_holes`
--         and `hole_numbers` (front/back).
--      d) Compute a differential when holes_completed = num_holes.
--      e) Skip entirely when tournaments.exclude_from_index = true OR
--         tournament_rounds.exclude_from_index = true (delete any prior row
--         to undo a previous contribution).
--   3. Rewrites trg_update_index_on_tournament_score to fire on per-hole or
--      summary writes so update_player_index_combined() runs in both paths.
--
-- The readers are updated in a follow-up migration so this one stays focused
-- on the write path and can be reviewed/rolled back independently.
-- =============================================================================


-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Per-round exclude flag
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.tournament_rounds
  ADD COLUMN IF NOT EXISTS exclude_from_index boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.tournament_rounds.exclude_from_index IS
  'When true, this round does not feed any player''s handicap index even if the parent tournament is included. Lets admins keep individual rounds (e.g. a fun mid-event round) out of the pool while the rest of the tournament counts.';


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Aggregator trigger — rewrite for dual-shape tournament_scores +
--    9h/18h awareness + exclude_from_index honouring.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.trg_upsert_tournament_round_result()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_round_id           uuid;
  v_tournament_id      uuid;
  v_player_id          uuid;
  v_season_id          uuid;
  v_course_id          uuid;
  v_num_holes          integer;
  v_hole_numbers       integer[];
  v_round_excluded     boolean;
  v_tournament_excluded boolean;
  v_tee_id             uuid;
  v_tee_name           text;
  v_tee_rating         numeric(4,1);
  v_tee_slope          integer;
  v_gross_perhole      integer;
  v_count_perhole      integer;
  v_gross_summary      integer;
  v_count_summary      integer;
  v_gross_total        integer;
  v_holes_completed    integer;
  v_differential       numeric(6,2);
  v_nine               text;     -- 'front' | 'back' | NULL (unknown / 18h)
BEGIN
  -- Determine which row to act on (NEW for INSERT/UPDATE, OLD for DELETE)
  IF TG_OP = 'DELETE' THEN
    v_round_id      := OLD.round_id;
    v_tournament_id := OLD.tournament_id;
    v_player_id     := OLD.player_id;
  ELSE
    v_round_id      := NEW.round_id;
    v_tournament_id := NEW.tournament_id;
    v_player_id     := NEW.player_id;
  END IF;

  -- ── 0. Skip entirely if tournament or round opts out. Also remove any
  --       previously-written row so toggling exclude_from_index on cleans
  --       the pool.
  SELECT t.season_id, t.course_id, COALESCE(t.exclude_from_index, false)
    INTO v_season_id, v_course_id, v_tournament_excluded
    FROM public.tournaments t
   WHERE t.id = v_tournament_id;

  SELECT r.num_holes, r.hole_numbers, COALESCE(r.exclude_from_index, false)
    INTO v_num_holes, v_hole_numbers, v_round_excluded
    FROM public.tournament_rounds r
   WHERE r.id = v_round_id;

  IF v_tournament_excluded OR v_round_excluded THEN
    DELETE FROM public.tournament_round_results
     WHERE round_id = v_round_id AND player_id = v_player_id;
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- ── 1. Resolve player's tee. Priority:
  --       (a) tournament_players.tee_id   (per-tournament assignment)
  --       (b) player_season_tee_preferences (per-season name match)
  --       (c) Blue tee on the course      (final fallback)
  SELECT te.id, te.name, te.rating, te.slope
    INTO v_tee_id, v_tee_name, v_tee_rating, v_tee_slope
    FROM public.tournament_players tp
    JOIN public.tees te ON te.id = tp.tee_id
   WHERE tp.tournament_id = v_tournament_id
     AND tp.player_id     = v_player_id
   LIMIT 1;

  IF v_tee_id IS NULL THEN
    SELECT te.id, te.name, te.rating, te.slope
      INTO v_tee_id, v_tee_name, v_tee_rating, v_tee_slope
      FROM public.player_season_tee_preferences ptp
      JOIN public.tees te
        ON te.course_id = v_course_id
       AND lower(te.name) = lower(ptp.preferred_tee_name)
     WHERE ptp.player_id = v_player_id
       AND ptp.season_id = v_season_id
     LIMIT 1;
  END IF;

  IF v_tee_id IS NULL THEN
    SELECT te.id, te.name, te.rating, te.slope
      INTO v_tee_id, v_tee_name, v_tee_rating, v_tee_slope
      FROM public.tees te
     WHERE te.course_id = v_course_id
       AND lower(te.name) = 'blue'
     LIMIT 1;
  END IF;

  -- ── 2. Detect 9h front / 9h back / 18h for the round.
  IF COALESCE(v_num_holes, 18) = 9 THEN
    IF v_hole_numbers IS NOT NULL AND array_length(v_hole_numbers, 1) > 0 THEN
      IF (SELECT MIN(h) FROM unnest(v_hole_numbers) AS h) >= 10 THEN
        v_nine := 'back';
      ELSIF (SELECT MAX(h) FROM unnest(v_hole_numbers) AS h) <= 9 THEN
        v_nine := 'front';
      END IF;
    END IF;
    -- Swap in 9h tee ratings/slope when available. Falls back to halving
    -- the 18h values so we never divide by zero or surprise admins with
    -- missing per-nine data.
    SELECT
      CASE
        WHEN v_nine = 'back'  AND te.back_nine_rating  IS NOT NULL THEN te.back_nine_rating
        WHEN v_nine = 'front' AND te.front_nine_rating IS NOT NULL THEN te.front_nine_rating
        ELSE NULLIF(v_tee_rating, 0) / 2.0
      END,
      CASE
        WHEN v_nine = 'back'  AND te.back_nine_slope  IS NOT NULL THEN te.back_nine_slope
        WHEN v_nine = 'front' AND te.front_nine_slope IS NOT NULL THEN te.front_nine_slope
        ELSE v_tee_slope
      END
      INTO v_tee_rating, v_tee_slope
      FROM public.tees te
     WHERE te.id = v_tee_id;
  END IF;

  -- ── 3. Collect gross + holes_completed from BOTH writer shapes:
  --       (a) per-hole rows: `score` + `hole_number` set, one row per hole
  --       (b) summary rows : `gross_score` set, `hole_scores` jsonb, hole_number NULL
  SELECT
    COALESCE(SUM(ts.score) FILTER (WHERE ts.score IS NOT NULL AND ts.hole_number IS NOT NULL), 0)::integer,
    COUNT(*)               FILTER (WHERE ts.score IS NOT NULL AND ts.hole_number IS NOT NULL)::integer
    INTO v_gross_perhole, v_count_perhole
    FROM public.tournament_scores ts
   WHERE ts.round_id = v_round_id
     AND ts.player_id = v_player_id;

  SELECT
    COALESCE(MAX(ts.gross_score), 0)::integer,
    COALESCE(MAX(CASE
      WHEN ts.hole_scores IS NOT NULL THEN jsonb_object_length(ts.hole_scores)
      WHEN ts.gross_score IS NOT NULL THEN COALESCE(v_num_holes, 18)
      ELSE 0
    END), 0)::integer
    INTO v_gross_summary, v_count_summary
    FROM public.tournament_scores ts
   WHERE ts.round_id   = v_round_id
     AND ts.player_id  = v_player_id
     AND ts.hole_number IS NULL
     AND ts.gross_score IS NOT NULL;

  -- Prefer summary when present (modern writers); otherwise fall back to per-hole.
  IF v_gross_summary > 0 THEN
    v_gross_total     := v_gross_summary;
    v_holes_completed := v_count_summary;
  ELSE
    v_gross_total     := v_gross_perhole;
    v_holes_completed := v_count_perhole;
  END IF;

  -- ── 4. No scores → make sure no stale result row lingers.
  IF v_holes_completed = 0 THEN
    DELETE FROM public.tournament_round_results
     WHERE round_id = v_round_id AND player_id = v_player_id;
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- ── 5. Compute differential only for complete rounds matching the round's
  --       configured length and only when tee data is usable.
  IF v_holes_completed = COALESCE(v_num_holes, 18)
     AND v_tee_slope IS NOT NULL AND v_tee_slope > 0
     AND v_tee_rating IS NOT NULL THEN
    v_differential := ROUND((v_gross_total - v_tee_rating) * 113.0 / v_tee_slope, 2);
  ELSE
    v_differential := NULL;
  END IF;

  -- ── 6. Upsert.
  INSERT INTO public.tournament_round_results (
    tournament_id, season_id, round_id, player_id,
    tee_id, tee_name, tee_rating, tee_slope,
    gross_total, holes_completed, differential
  ) VALUES (
    v_tournament_id, v_season_id, v_round_id, v_player_id,
    v_tee_id, v_tee_name, v_tee_rating, v_tee_slope,
    v_gross_total, v_holes_completed, v_differential
  )
  ON CONFLICT (round_id, player_id) DO UPDATE SET
    tournament_id   = EXCLUDED.tournament_id,
    season_id       = EXCLUDED.season_id,
    tee_id          = EXCLUDED.tee_id,
    tee_name        = EXCLUDED.tee_name,
    tee_rating      = EXCLUDED.tee_rating,
    tee_slope       = EXCLUDED.tee_slope,
    gross_total     = EXCLUDED.gross_total,
    holes_completed = EXCLUDED.holes_completed,
    differential    = EXCLUDED.differential,
    updated_at      = now();

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Re-bind the trigger so the new function body is what fires. (DROP+CREATE
-- is needed because CREATE OR REPLACE doesn't change the function attached
-- to an existing trigger when the signature changes; here only the body
-- changed but we re-attach defensively.)
DROP TRIGGER IF EXISTS trg_tournament_scores_upsert_round_result ON public.tournament_scores;
CREATE TRIGGER trg_tournament_scores_upsert_round_result
  AFTER INSERT OR UPDATE OR DELETE ON public.tournament_scores
  FOR EACH ROW EXECUTE FUNCTION public.trg_upsert_tournament_round_result();


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Index-update trigger — fire on per-hole OR summary transitions.
--    The previous version only checked NEW.gross_score; per-hole writes
--    (where NEW.score becomes non-NULL but NEW.gross_score stays NULL) never
--    triggered an index refresh.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.trg_update_index_on_tournament_score()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_id uuid;
  v_fire      boolean := false;
BEGIN
  v_player_id := NEW.player_id;
  IF v_player_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_fire := (NEW.score IS NOT NULL) OR (NEW.gross_score IS NOT NULL);
  ELSE -- UPDATE
    v_fire :=
      (OLD.score        IS DISTINCT FROM NEW.score        AND NEW.score        IS NOT NULL) OR
      (OLD.gross_score  IS DISTINCT FROM NEW.gross_score  AND NEW.gross_score  IS NOT NULL);
  END IF;

  IF v_fire THEN
    PERFORM public.update_player_index_combined(v_player_id);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_update_index_on_tournament_score ON public.tournament_scores;
CREATE TRIGGER trigger_update_index_on_tournament_score
  AFTER INSERT OR UPDATE ON public.tournament_scores
  FOR EACH ROW EXECUTE FUNCTION public.trg_update_index_on_tournament_score();
