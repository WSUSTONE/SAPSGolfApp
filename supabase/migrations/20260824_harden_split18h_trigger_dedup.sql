-- =============================================================================
-- Harden trg_upsert_tournament_round_result against duplicate summary rows.
--
-- The 18-hole path (step 2a) summed hole_scores across EVERY summary row
-- (hole_number IS NULL) for a player/round. An individual round can accumulate
-- two summary rows — e.g. an admin-page entry (playing_group_id NULL) plus a
-- playing-group entry — and the sum then saw 18 "front" holes instead of 9, so
-- the front_count = 9 guard failed and the differential came out NULL (the round
-- silently dropped from the index). This picks the SINGLE most-complete summary
-- row first, so duplicates can't corrupt the differential.
--
-- Only step 2a changed; everything else is byte-for-byte the prior version
-- (20260629_split_18h_into_two_9h.sql). The 9h path already uses MAX() and is
-- duplicate-safe; the per-hole fallback only runs when no summary row exists.
-- =============================================================================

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

    -- ── 2a. Per-nine gross from the SINGLE most-complete summary row ──────────
    -- (Picking one row — rather than summing across all summary rows — makes
    -- this robust to duplicate summary rows for the same player/round.)
    SELECT
      COALESCE(SUM(
        CASE WHEN he.key::integer BETWEEN 1 AND 9 THEN (he.value::text)::integer END
      ), 0)::integer,
      COUNT(
        CASE WHEN he.key::integer BETWEEN 1 AND 9 THEN 1 END
      )::integer,
      COALESCE(SUM(
        CASE WHEN he.key::integer BETWEEN 10 AND 18 THEN (he.value::text)::integer END
      ), 0)::integer,
      COUNT(
        CASE WHEN he.key::integer BETWEEN 10 AND 18 THEN 1 END
      )::integer
      INTO v_front_gross, v_front_count, v_back_gross, v_back_count
      FROM (
        SELECT ts.hole_scores
          FROM public.tournament_scores ts
         WHERE ts.round_id    = v_round_id
           AND ts.player_id   = v_player_id
           AND ts.hole_number IS NULL
           AND ts.hole_scores IS NOT NULL
         ORDER BY jsonb_object_length(ts.hole_scores) DESC, ts.updated_at DESC NULLS LAST
         LIMIT 1
      ) chosen
      CROSS JOIN LATERAL jsonb_each(chosen.hole_scores) AS he;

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
