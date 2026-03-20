-- =============================================================================
-- import_historical_tournament_score: Import a single historical tournament
-- score row. Designed to be called in a loop from the app layer which parses
-- a CSV file. Resolves all references by name so the CSV only needs
-- human-readable values.
--
-- CSV columns expected:
--   tournament_name, tournament_date, season_name, course_name,
--   player_name, tee_name, handicap, gross_score, net_score
-- =============================================================================

CREATE OR REPLACE FUNCTION public.import_historical_tournament_score(
  p_tournament_name  text,
  p_tournament_date  date,
  p_season_name      text,
  p_course_name      text,
  p_player_name      text,
  p_tee_name         text,
  p_handicap         numeric,
  p_gross_score      integer,
  p_net_score        integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season_id       uuid;
  v_course_id       uuid;
  v_player_id       uuid;
  v_tee_id          uuid;
  v_tee_rating      numeric(4,1);
  v_tee_slope       integer;
  v_tournament_id   uuid;
  v_round_id        uuid;
  v_tp_id           uuid;
  v_differential    numeric(6,2);
  v_result_id       uuid;
BEGIN
  -- ─── 1. Resolve season by name ────────────────────────────────────────
  SELECT s.id INTO v_season_id
    FROM public.seasons s
   WHERE lower(trim(s.name)) = lower(trim(p_season_name))
   LIMIT 1;

  IF v_season_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Season not found: %s', p_season_name)
    );
  END IF;

  -- ─── 2. Resolve course by name ───────────────────────────────────────
  SELECT c.id INTO v_course_id
    FROM public.courses c
   WHERE lower(trim(c.name)) = lower(trim(p_course_name))
   LIMIT 1;

  IF v_course_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Course not found: %s', p_course_name)
    );
  END IF;

  -- ─── 3. Resolve player by name ───────────────────────────────────────
  SELECT p.id INTO v_player_id
    FROM public.players p
   WHERE lower(trim(p.name)) = lower(trim(p_player_name))
   LIMIT 1;

  IF v_player_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Player not found: %s', p_player_name)
    );
  END IF;

  -- ─── 4. Resolve tee by name + course ─────────────────────────────────
  SELECT te.id, te.rating, te.slope
    INTO v_tee_id, v_tee_rating, v_tee_slope
    FROM public.tees te
   WHERE te.course_id = v_course_id
     AND lower(trim(te.name)) = lower(trim(p_tee_name))
   LIMIT 1;

  IF v_tee_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Tee "%s" not found on course "%s"', p_tee_name, p_course_name)
    );
  END IF;

  -- ─── 5. Find or create tournament ────────────────────────────────────
  SELECT t.id INTO v_tournament_id
    FROM public.tournaments t
   WHERE lower(trim(t.name)) = lower(trim(p_tournament_name))
     AND t.season_id = v_season_id
   LIMIT 1;

  IF v_tournament_id IS NULL THEN
    INSERT INTO public.tournaments (
      name, season_id, course_id, start_date, end_date,
      status, scoring_type, format_category, format_subtype, is_test
    ) VALUES (
      p_tournament_name, v_season_id, v_course_id, p_tournament_date, p_tournament_date,
      'completed', 'gross', 'individual', 'stroke_play', false
    )
    RETURNING id INTO v_tournament_id;
  ELSE
    -- Expand date range if this round falls outside existing dates
    UPDATE public.tournaments
       SET start_date = LEAST(start_date, p_tournament_date),
           end_date   = GREATEST(end_date, p_tournament_date)
     WHERE id = v_tournament_id;
  END IF;

  -- ─── 6. Find or create tournament round for this date ────────────────
  SELECT tr.id INTO v_round_id
    FROM public.tournament_rounds tr
   WHERE tr.tournament_id = v_tournament_id
     AND tr.date = p_tournament_date
   LIMIT 1;

  IF v_round_id IS NULL THEN
    INSERT INTO public.tournament_rounds (
      tournament_id, round_number, date, status
    ) VALUES (
      v_tournament_id,
      (SELECT COALESCE(MAX(round_number), 0) + 1
         FROM public.tournament_rounds
        WHERE tournament_id = v_tournament_id),
      p_tournament_date,
      'completed'
    )
    RETURNING id INTO v_round_id;
  END IF;

  -- ─── 7. Find or create tournament_player ─────────────────────────────
  SELECT tp.id INTO v_tp_id
    FROM public.tournament_players tp
   WHERE tp.tournament_id = v_tournament_id
     AND tp.player_id = v_player_id
   LIMIT 1;

  IF v_tp_id IS NULL THEN
    INSERT INTO public.tournament_players (
      tournament_id, player_id, is_active
    ) VALUES (
      v_tournament_id, v_player_id, true
    )
    RETURNING id INTO v_tp_id;
  END IF;

  -- ─── 8. Compute differential ─────────────────────────────────────────
  IF v_tee_slope IS NOT NULL AND v_tee_slope > 0
     AND v_tee_rating IS NOT NULL THEN
    v_differential := ROUND((p_gross_score - v_tee_rating) * 113.0 / v_tee_slope, 2);
  ELSE
    v_differential := NULL;
  END IF;

  -- ─── 9. Upsert tournament_round_results ──────────────────────────────
  INSERT INTO public.tournament_round_results (
    tournament_id, season_id, round_id, player_id,
    tee_id, tee_name, tee_rating, tee_slope,
    gross_total, net_total, holes_completed, differential
  ) VALUES (
    v_tournament_id, v_season_id, v_round_id, v_player_id,
    v_tee_id, p_tee_name, v_tee_rating, v_tee_slope,
    p_gross_score, p_net_score, 18, v_differential
  )
  ON CONFLICT (round_id, player_id) DO UPDATE SET
    tee_id          = EXCLUDED.tee_id,
    tee_name        = EXCLUDED.tee_name,
    tee_rating      = EXCLUDED.tee_rating,
    tee_slope       = EXCLUDED.tee_slope,
    gross_total     = EXCLUDED.gross_total,
    net_total       = EXCLUDED.net_total,
    holes_completed = EXCLUDED.holes_completed,
    differential    = EXCLUDED.differential,
    updated_at      = now()
  RETURNING id INTO v_result_id;

  RETURN jsonb_build_object(
    'success', true,
    'tournament_id', v_tournament_id,
    'round_id', v_round_id,
    'player_id', v_player_id,
    'result_id', v_result_id,
    'differential', v_differential,
    'tee', p_tee_name,
    'rating', v_tee_rating,
    'slope', v_tee_slope
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.import_historical_tournament_score(
  text, date, text, text, text, text, numeric, integer, integer
) TO authenticated;


-- =============================================================================
-- Batch wrapper: import_historical_tournament_scores_batch
-- Accepts a JSON array of score objects, returns per-row results.
-- Useful for calling from the app layer after parsing CSV.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.import_historical_tournament_scores_batch(
  p_scores jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row       jsonb;
  v_result    jsonb;
  v_results   jsonb[] := '{}';
  v_success   integer := 0;
  v_failed    integer := 0;
  v_idx       integer := 0;
BEGIN
  FOR v_row IN SELECT * FROM jsonb_array_elements(p_scores)
  LOOP
    v_idx := v_idx + 1;

    BEGIN
      v_result := public.import_historical_tournament_score(
        (v_row ->> 'tournament_name')::text,
        (v_row ->> 'tournament_date')::date,
        (v_row ->> 'season_name')::text,
        (v_row ->> 'course_name')::text,
        (v_row ->> 'player_name')::text,
        (v_row ->> 'tee_name')::text,
        (v_row ->> 'handicap')::numeric,
        (v_row ->> 'gross_score')::integer,
        (v_row ->> 'net_score')::integer
      );

      IF (v_result ->> 'success')::boolean THEN
        v_success := v_success + 1;
      ELSE
        v_failed := v_failed + 1;
      END IF;

      v_results := v_results || jsonb_build_object(
        'row', v_idx,
        'result', v_result
      );
    EXCEPTION WHEN OTHERS THEN
      v_failed := v_failed + 1;
      v_results := v_results || jsonb_build_object(
        'row', v_idx,
        'result', jsonb_build_object(
          'success', false,
          'error', SQLERRM
        )
      );
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'total', v_idx,
    'success', v_success,
    'failed', v_failed,
    'results', to_jsonb(v_results)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.import_historical_tournament_scores_batch(jsonb) TO authenticated;
