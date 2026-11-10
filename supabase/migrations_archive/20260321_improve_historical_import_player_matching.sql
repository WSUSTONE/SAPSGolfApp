-- =============================================================================
-- Improve historical 9-hole import player matching
-- - Supports player_alias (sheet/tab name) as a fallback identifier
-- - Adds safe last-name fallback when alias is a single token (e.g., "Tran")
-- - Returns clearer errors for "not found" and "ambiguous" matches
-- =============================================================================

CREATE OR REPLACE FUNCTION public.import_historical_tournament_9h_score(
  p_player_name      text,
  p_round_number     integer,
  p_course_nickname  text,
  p_gross_score      integer,
  p_rating           numeric,
  p_slope            integer,
  p_differential     numeric,
  p_season_name      text DEFAULT NULL,
  p_player_alias     text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_id           uuid;
  v_season_id           uuid;
  v_record_id           uuid;
  v_player_name_norm    text;
  v_player_alias_norm   text;
  v_alias_last_token    text;
  v_alias_has_space     boolean;
  v_candidate_ids       uuid[];
  v_candidate_names     text[];
  v_candidate_count     integer;
  v_match_method        text;
BEGIN
  v_player_name_norm := regexp_replace(lower(trim(coalesce(p_player_name, ''))), '\\s+', ' ', 'g');
  v_player_alias_norm := regexp_replace(lower(trim(coalesce(p_player_alias, ''))), '\\s+', ' ', 'g');
  v_alias_has_space := position(' ' in v_player_alias_norm) > 0;

  -- 1) Exact normalized full-name match from spreadsheet cell (preferred)
  SELECT p.id
    INTO v_player_id
    FROM public.players p
   WHERE regexp_replace(lower(trim(p.name)), '\\s+', ' ', 'g') = v_player_name_norm
   LIMIT 1;

  IF v_player_id IS NOT NULL THEN
    v_match_method := 'exact_player_name';
  END IF;

  -- 2) Exact normalized alias/tab match (if provided)
  IF v_player_id IS NULL AND v_player_alias_norm <> '' THEN
    SELECT p.id
      INTO v_player_id
      FROM public.players p
     WHERE regexp_replace(lower(trim(p.name)), '\\s+', ' ', 'g') = v_player_alias_norm
     LIMIT 1;

    IF v_player_id IS NOT NULL THEN
      v_match_method := 'exact_player_alias';
    END IF;
  END IF;

  -- 3) If alias is a single token, try unique last-name match (safe)
  IF v_player_id IS NULL AND v_player_alias_norm <> '' AND NOT v_alias_has_space THEN
    v_alias_last_token := v_player_alias_norm;

    SELECT
      array_agg(p.id ORDER BY p.name),
      array_agg(p.name ORDER BY p.name),
      count(*)
    INTO v_candidate_ids, v_candidate_names, v_candidate_count
    FROM public.players p
    WHERE split_part(
            regexp_replace(lower(trim(p.name)), '\\s+', ' ', 'g'),
            ' ',
            array_length(string_to_array(regexp_replace(lower(trim(p.name)), '\\s+', ' ', 'g'), ' '), 1)
          ) = v_alias_last_token;

    IF coalesce(v_candidate_count, 0) = 1 THEN
      v_player_id := v_candidate_ids[1];
      v_match_method := 'last_name_alias';
    ELSIF coalesce(v_candidate_count, 0) > 1 THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', format('Ambiguous player alias "%s" matched %s players: %s', p_player_alias, v_candidate_count, array_to_string(v_candidate_names, ', ')),
        'error_code', 'ambiguous_player_alias'
      );
    END IF;
  END IF;

  IF v_player_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Player not found: %s%s', coalesce(p_player_name, ''), case when coalesce(trim(p_player_alias), '') <> '' then format(' (alias: %s)', p_player_alias) else '' end),
      'error_code', 'player_not_found'
    );
  END IF;

  -- Optionally resolve season
  IF p_season_name IS NOT NULL THEN
    SELECT s.id INTO v_season_id
      FROM public.seasons s
     WHERE lower(trim(s.name)) = lower(trim(p_season_name))
     LIMIT 1;
  END IF;

  INSERT INTO public.historical_tournament_scores (
    player_id, season_id, round_number, course_nickname,
    gross_score, rating, slope, differential
  ) VALUES (
    v_player_id, v_season_id, p_round_number, p_course_nickname,
    p_gross_score, p_rating, p_slope, p_differential
  )
  RETURNING id INTO v_record_id;

  RETURN jsonb_build_object(
    'success', true,
    'id', v_record_id,
    'player_id', v_player_id,
    'matched_by', v_match_method
  );

EXCEPTION WHEN others THEN
  RETURN jsonb_build_object(
    'success', false,
    'error', SQLERRM
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.import_historical_tournament_9h_score(
  text, integer, text, integer, numeric, integer, numeric, text, text
) TO authenticated;


CREATE OR REPLACE FUNCTION public.import_historical_tournament_9h_scores_batch(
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
      v_result := public.import_historical_tournament_9h_score(
        (v_row ->> 'player_name')::text,
        (v_row ->> 'round_number')::integer,
        (v_row ->> 'course_nickname')::text,
        (v_row ->> 'gross_score')::integer,
        (v_row ->> 'rating')::numeric,
        (v_row ->> 'slope')::integer,
        (v_row ->> 'differential')::numeric,
        (v_row ->> 'season_name')::text,
        (v_row ->> 'player_alias')::text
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

GRANT EXECUTE ON FUNCTION public.import_historical_tournament_9h_scores_batch(jsonb) TO authenticated;
