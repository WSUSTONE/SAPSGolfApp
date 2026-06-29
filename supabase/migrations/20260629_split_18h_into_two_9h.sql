-- =============================================================================
-- Split 18-hole tournament rounds into two 9-hole differentials.
--
-- SAPS operates a 9h handicap index. When a tournament round covers 18 holes,
-- storing a single combined differential hides variation between a player's
-- front and back nine. A 38+52 round averaged to 45 looks identical to a
-- 45+45 round; the player who shot 38 gets no credit for their strong nine.
--
-- Fix: when tournament_scores carries hole_scores JSONB (or per-hole rows)
-- for an 18h round, the trigger writes two tournament_round_results rows
-- (nine='front' and nine='back'), each with its own gross total, tee rating,
-- and 9h differential. The best-N selection then treats each nine as a
-- separate entry so a good nine can make the cut on its own merit.
-- Existing 9h-round rows are unchanged (nine='').
--
-- Schema changes:
--   * tournament_round_results.nine  text NOT NULL DEFAULT ''
--   * UNIQUE constraint widened to (round_id, player_id, nine)
--
-- Function changes:
--   * trg_upsert_tournament_round_result  -- split writer for 18h rounds
--   * get_player_tournament_differentials -- show "(Front 9)" / "(Back 9)"
--   * get_player_tournament_handicap_card -- show "(Front 9)" / "(Back 9)"
-- =============================================================================


-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Schema: nine column + widened unique constraint
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.tournament_round_results
  ADD COLUMN IF NOT EXISTS nine text NOT NULL DEFAULT '';

COMMENT ON COLUMN public.tournament_round_results.nine IS
  'Empty string for true 9-hole rounds. ''front'' or ''back'' for the two halves of a split 18-hole round.';

-- Widen the uniqueness constraint so (round, player, front) and
-- (round, player, back) can coexist.
ALTER TABLE public.tournament_round_results
  DROP CONSTRAINT IF EXISTS tournament_round_results_unique;

ALTER TABLE public.tournament_round_results
  ADD CONSTRAINT tournament_round_results_unique UNIQUE (round_id, player_id, nine);


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Trigger rewrite: split 18h rounds into front/back result rows
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.trg_upsert_tournament_round_result()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_round_id              uuid;
  v_tournament_id         uuid;
  v_player_id             uuid;
  v_season_id             uuid;
  v_course_id             uuid;
  v_num_holes             integer;
  v_hole_numbers          integer[];
  v_round_excluded        boolean;
  v_tournament_excluded   boolean;

  -- resolved tee
  v_tee_id                uuid;
  v_tee_name              text;
  v_tee_rating            numeric(4,1);
  v_tee_slope             integer;

  -- 9h-round path
  v_gross_perhole         integer;
  v_count_perhole         integer;
  v_gross_summary         integer;
  v_count_summary         integer;
  v_gross_total           integer;
  v_holes_completed       integer;
  v_differential          numeric(6,2);
  v_nine                  text;       -- 'front' | 'back' | NULL for tee-rating lookup in 9h path

  -- 18h split path
  v_front_gross           integer;
  v_front_count           integer;
  v_back_gross            integer;
  v_back_count            integer;
  v_front_rating          numeric(4,1);
  v_front_slope           integer;
  v_back_rating           numeric(4,1);
  v_back_slope            integer;
  v_front_diff            numeric(6,2);
  v_back_diff             numeric(6,2);
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_round_id      := OLD.round_id;
    v_tournament_id := OLD.tournament_id;
    v_player_id     := OLD.player_id;
  ELSE
    v_round_id      := NEW.round_id;
    v_tournament_id := NEW.tournament_id;
    v_player_id     := NEW.player_id;
  END IF;

  -- ── 0. Check exclude flags; clean up and bail if excluded ─────────────────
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

  -- ── 1. Resolve tee: tournament assignment → season preference → Blue ──────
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

  -- ── 2. Branch on round length ─────────────────────────────────────────────
  IF COALESCE(v_num_holes, 18) = 18 THEN

    -- ── 2a. Collect per-nine gross from hole_scores JSONB (modern summary writer)
    SELECT
      COALESCE(SUM(
        CASE WHEN key::integer BETWEEN 1 AND 9 THEN (value::text)::integer END
      ), 0)::integer,
      COUNT(
        CASE WHEN key::integer BETWEEN 1 AND 9 THEN 1 END
      )::integer,
      COALESCE(SUM(
        CASE WHEN key::integer BETWEEN 10 AND 18 THEN (value::text)::integer END
      ), 0)::integer,
      COUNT(
        CASE WHEN key::integer BETWEEN 10 AND 18 THEN 1 END
      )::integer
      INTO v_front_gross, v_front_count, v_back_gross, v_back_count
      FROM public.tournament_scores ts, jsonb_each(ts.hole_scores)
     WHERE ts.round_id    = v_round_id
       AND ts.player_id   = v_player_id
       AND ts.hole_number IS NULL
       AND ts.hole_scores IS NOT NULL;

    -- ── 2b. Fall back to per-hole rows (legacy writer) when no JSONB summary
    IF COALESCE(v_front_count, 0) = 0 AND COALESCE(v_back_count, 0) = 0 THEN
      SELECT
        COALESCE(SUM(CASE WHEN ts.hole_number BETWEEN 1  AND 9  THEN ts.score END), 0)::integer,
        COUNT(   CASE WHEN ts.hole_number BETWEEN 1  AND 9  AND ts.score IS NOT NULL THEN 1 END)::integer,
        COALESCE(SUM(CASE WHEN ts.hole_number BETWEEN 10 AND 18 THEN ts.score END), 0)::integer,
        COUNT(   CASE WHEN ts.hole_number BETWEEN 10 AND 18 AND ts.score IS NOT NULL THEN 1 END)::integer
        INTO v_front_gross, v_front_count, v_back_gross, v_back_count
        FROM public.tournament_scores ts
       WHERE ts.round_id    = v_round_id
         AND ts.player_id   = v_player_id
         AND ts.hole_number IS NOT NULL;
    END IF;

    -- ── 2c. No scores at all — remove all result rows and bail
    IF COALESCE(v_front_count, 0) = 0 AND COALESCE(v_back_count, 0) = 0 THEN
      DELETE FROM public.tournament_round_results
       WHERE round_id = v_round_id AND player_id = v_player_id;
      RETURN COALESCE(NEW, OLD);
    END IF;

    -- ── 2d. Resolve per-nine tee ratings; fall back to halved 18h values
    SELECT
      COALESCE(te.front_nine_rating, NULLIF(v_tee_rating, 0) / 2.0),
      COALESCE(te.front_nine_slope,  v_tee_slope),
      COALESCE(te.back_nine_rating,  NULLIF(v_tee_rating, 0) / 2.0),
      COALESCE(te.back_nine_slope,   v_tee_slope)
      INTO v_front_rating, v_front_slope, v_back_rating, v_back_slope
      FROM public.tees te
     WHERE te.id = v_tee_id;

    -- ── 2e. Compute differentials only for complete nines
    IF COALESCE(v_front_count, 0) = 9
       AND v_front_slope IS NOT NULL AND v_front_slope > 0
       AND v_front_rating IS NOT NULL THEN
      v_front_diff := ROUND((v_front_gross - v_front_rating) * 113.0 / v_front_slope, 2);
    ELSE
      v_front_diff := NULL;
    END IF;

    IF COALESCE(v_back_count, 0) = 9
       AND v_back_slope IS NOT NULL AND v_back_slope > 0
       AND v_back_rating IS NOT NULL THEN
      v_back_diff := ROUND((v_back_gross - v_back_rating) * 113.0 / v_back_slope, 2);
    ELSE
      v_back_diff := NULL;
    END IF;

    -- ── 2f. Remove any legacy single-row (nine='') left over from before migration
    DELETE FROM public.tournament_round_results
     WHERE round_id = v_round_id AND player_id = v_player_id AND nine = '';

    -- ── 2g. Upsert front nine row
    IF COALESCE(v_front_count, 0) > 0 THEN
      INSERT INTO public.tournament_round_results (
        tournament_id, season_id, round_id, player_id, nine,
        tee_id, tee_name, tee_rating, tee_slope,
        gross_total, holes_completed, differential
      ) VALUES (
        v_tournament_id, v_season_id, v_round_id, v_player_id, 'front',
        v_tee_id, v_tee_name, v_front_rating, v_front_slope,
        v_front_gross, v_front_count, v_front_diff
      )
      ON CONFLICT (round_id, player_id, nine) DO UPDATE SET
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
    END IF;

    -- ── 2h. Upsert back nine row
    IF COALESCE(v_back_count, 0) > 0 THEN
      INSERT INTO public.tournament_round_results (
        tournament_id, season_id, round_id, player_id, nine,
        tee_id, tee_name, tee_rating, tee_slope,
        gross_total, holes_completed, differential
      ) VALUES (
        v_tournament_id, v_season_id, v_round_id, v_player_id, 'back',
        v_tee_id, v_tee_name, v_back_rating, v_back_slope,
        v_back_gross, v_back_count, v_back_diff
      )
      ON CONFLICT (round_id, player_id, nine) DO UPDATE SET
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
    END IF;

  ELSE
    -- ── 3. 9h round: existing logic unchanged, row stored with nine='' ───────

    -- Identify front vs back for tee rating selection
    IF v_hole_numbers IS NOT NULL AND array_length(v_hole_numbers, 1) > 0 THEN
      IF (SELECT MIN(h) FROM unnest(v_hole_numbers) AS h) >= 10 THEN
        v_nine := 'back';
      ELSIF (SELECT MAX(h) FROM unnest(v_hole_numbers) AS h) <= 9 THEN
        v_nine := 'front';
      END IF;
    END IF;

    -- Swap in 9h tee ratings when available; fall back to halved 18h values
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

    -- Collect gross from per-hole rows
    SELECT
      COALESCE(SUM(ts.score) FILTER (WHERE ts.score IS NOT NULL AND ts.hole_number IS NOT NULL), 0)::integer,
      COUNT(*)               FILTER (WHERE ts.score IS NOT NULL AND ts.hole_number IS NOT NULL)::integer
      INTO v_gross_perhole, v_count_perhole
      FROM public.tournament_scores ts
     WHERE ts.round_id  = v_round_id
       AND ts.player_id = v_player_id;

    -- Collect gross from summary rows (gross_score + hole_scores JSONB)
    SELECT
      COALESCE(MAX(ts.gross_score), 0)::integer,
      COALESCE(MAX(CASE
        WHEN ts.hole_scores IS NOT NULL THEN jsonb_object_length(ts.hole_scores)
        WHEN ts.gross_score IS NOT NULL THEN COALESCE(v_num_holes, 9)
        ELSE 0
      END), 0)::integer
      INTO v_gross_summary, v_count_summary
      FROM public.tournament_scores ts
     WHERE ts.round_id    = v_round_id
       AND ts.player_id   = v_player_id
       AND ts.hole_number IS NULL
       AND ts.gross_score IS NOT NULL;

    -- Prefer summary when present; fall back to per-hole
    IF v_gross_summary > 0 THEN
      v_gross_total     := v_gross_summary;
      v_holes_completed := v_count_summary;
    ELSE
      v_gross_total     := v_gross_perhole;
      v_holes_completed := v_count_perhole;
    END IF;

    -- No scores → remove any stale result row and bail
    IF v_holes_completed = 0 THEN
      DELETE FROM public.tournament_round_results
       WHERE round_id = v_round_id AND player_id = v_player_id AND nine = '';
      RETURN COALESCE(NEW, OLD);
    END IF;

    -- Compute differential only for complete rounds
    IF v_holes_completed = COALESCE(v_num_holes, 9)
       AND v_tee_slope IS NOT NULL AND v_tee_slope > 0
       AND v_tee_rating IS NOT NULL THEN
      v_differential := ROUND((v_gross_total - v_tee_rating) * 113.0 / v_tee_slope, 2);
    ELSE
      v_differential := NULL;
    END IF;

    -- Upsert (nine='')
    INSERT INTO public.tournament_round_results (
      tournament_id, season_id, round_id, player_id, nine,
      tee_id, tee_name, tee_rating, tee_slope,
      gross_total, holes_completed, differential
    ) VALUES (
      v_tournament_id, v_season_id, v_round_id, v_player_id, '',
      v_tee_id, v_tee_name, v_tee_rating, v_tee_slope,
      v_gross_total, v_holes_completed, v_differential
    )
    ON CONFLICT (round_id, player_id, nine) DO UPDATE SET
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

  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Re-attach trigger
DROP TRIGGER IF EXISTS trg_tournament_scores_upsert_round_result ON public.tournament_scores;
CREATE TRIGGER trg_tournament_scores_upsert_round_result
  AFTER INSERT OR UPDATE OR DELETE ON public.tournament_scores
  FOR EACH ROW EXECUTE FUNCTION public.trg_upsert_tournament_round_result();


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. get_player_tournament_differentials — label split rows
--    No structural change; the CASE WHEN holes_completed=18 branch simply
--    never fires once all 18h rounds are split into 9h rows. We only add the
--    "(Front 9)" / "(Back 9)" suffix to tournament_name.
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
      -- All rows now represent 9h rounds; normalise to 18h-eq and 9h-eq pair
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

    UNION ALL

    -- Historical differentials (always 9h-equivalent)
    SELECT
      hs.id                                   AS tournament_score_id,
      ('Historical: ' || hs.course_nickname)  AS tournament_name,
      ('2025-01-01'::date - hs.round_number)  AS round_date,
      hs.gross_score                          AS gross_total,
      hs.rating                               AS rating,
      hs.slope                                AS slope,
      ROUND(hs.differential * 2.0, 2)         AS diff_18h,
      hs.differential                         AS diff_9h_eq
    FROM public.historical_tournament_scores hs
    WHERE hs.player_id  = p_player_id
      AND (hs.season_id = p_season_id OR hs.season_id IS NULL)
      AND hs.differential IS NOT NULL
  ),
  -- last_m: most recent M rounds across combined pool
  last_m_pool AS (
    SELECT *
      FROM all_rounds
     ORDER BY round_date DESC
     LIMIT CASE WHEN v_last_m IS NOT NULL THEN v_last_m ELSE 2147483647 END
  ),
  -- best_n: lowest N differentials from that pool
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
    b.diff_9h_eq  AS differential_9h_eq
  FROM best_n_pool b;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_differentials(uuid, uuid) TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 4. get_player_tournament_handicap_card — label split rows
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
  all_rows AS (
    -- Real tournament rounds (9h rows and split 18h rows)
    SELECT
      rr.id                  AS row_id,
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
      END                    AS differential_9h
    FROM public.tournament_round_results rr
    JOIN public.tournaments t        ON t.id  = rr.tournament_id
    JOIN public.tournament_rounds tr ON tr.id = rr.round_id
    WHERE rr.player_id       = p_player_id
      AND rr.season_id       = v_season_id
      AND rr.holes_completed IN (9, 18)
      AND rr.differential    IS NOT NULL

    UNION ALL

    -- Historical rounds (always 9h-equivalent)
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
    WHERE hs.player_id  = p_player_id
      AND (hs.season_id = v_season_id OR hs.season_id IS NULL)
      AND hs.differential IS NOT NULL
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
