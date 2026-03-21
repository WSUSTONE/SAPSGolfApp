-- =============================================================================
-- Harden player match generation RPCs for tee-mapping based scheduling
-- =============================================================================

-- Replace legacy signatures that caused drift across callers.
DROP FUNCTION IF EXISTS public.populate_player_matches_for_match(uuid, time, integer);
DROP FUNCTION IF EXISTS public.populate_player_matches_for_week(uuid, integer, time, integer);
DROP FUNCTION IF EXISTS public.populate_player_matches_for_week(integer, uuid, text, time, integer);

CREATE OR REPLACE FUNCTION public.populate_player_matches_for_match(
  p_match_id uuid,
  p_nine_to_play text DEFAULT NULL,
  p_first_tee_time time DEFAULT NULL,
  p_tee_time_gap_minutes integer DEFAULT 8
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pairing RECORD;
  v_match RECORD;
  v_season_id uuid;
  v_course_id uuid;
  v_nine_to_play integer DEFAULT 9;
  v_nine_mode text := COALESCE(NULLIF(lower(p_nine_to_play), ''), 'mixed');
  v_tee_time_counter integer DEFAULT 0;
  v_result json;
  v_player_matches_created integer DEFAULT 0;
BEGIN
  SELECT m.* INTO v_match
    FROM public.matches m
   WHERE m.id = p_match_id;

  IF v_match IS NULL THEN
    RAISE EXCEPTION 'Match not found: %', p_match_id;
  END IF;

  v_season_id := v_match.season_id;
  v_course_id := v_match.course_id;

  SELECT s.nine_to_play
    INTO v_nine_to_play
  FROM public.seasons s
  WHERE s.id = v_season_id
  LIMIT 1;

  IF v_nine_to_play IS NULL THEN
    v_nine_to_play := 9;
  END IF;

  DELETE FROM public.player_matches
  WHERE match_id = p_match_id;

  FOR v_pairing IN
    SELECT
      t1.id AS team1_id,
      t2.id AS team2_id,
      tp1.player_id AS player1_id,
      tp1.position AS player1_position,
      tp2.player_id AS player2_id,
      tp2.position AS player2_position
    FROM public.matches m
    JOIN public.team_match_pairs tmp ON tmp.match_id = m.id
    JOIN public.teams t1 ON t1.id = tmp.team1_id
    JOIN public.teams t2 ON t2.id = tmp.team2_id
    JOIN public.team_players tp1 ON tp1.team_id = t1.id
    JOIN public.team_players tp2 ON tp2.team_id = t2.id
    WHERE m.id = p_match_id
      AND tp1.position = tp2.position
    ORDER BY LEAST(t1.id, t2.id), t1.id, tp1.position
  LOOP
    DECLARE
      v_player1_tee_id uuid;
      v_player2_tee_id uuid;
      v_player1_tee_time time;
      v_player2_tee_time time;
      v_player1_nine text;
      v_player2_nine text;
    BEGIN
      v_player1_tee_id := public.get_player_tee_for_match(
        v_pairing.player1_id,
        v_season_id,
        v_course_id,
        v_pairing.player1_position
      );

      v_player2_tee_id := public.get_player_tee_for_match(
        v_pairing.player2_id,
        v_season_id,
        v_course_id,
        v_pairing.player2_position
      );

      IF p_first_tee_time IS NOT NULL THEN
        v_player1_tee_time := (
          p_first_tee_time::time + (v_tee_time_counter * p_tee_time_gap_minutes || ' minutes')::interval
        )::time;
        v_player2_tee_time := (
          p_first_tee_time::time + ((v_tee_time_counter + 1) * p_tee_time_gap_minutes || ' minutes')::interval
        )::time;
        v_tee_time_counter := v_tee_time_counter + 2;
      END IF;

      v_player1_nine := CASE
        WHEN v_nine_mode = 'front' THEN 'front'
        WHEN v_nine_mode = 'back' THEN 'back'
        WHEN v_pairing.player1_position <= 3 THEN 'front'
        ELSE 'back'
      END;

      v_player2_nine := CASE
        WHEN v_nine_mode = 'front' THEN 'front'
        WHEN v_nine_mode = 'back' THEN 'back'
        WHEN v_pairing.player2_position <= 3 THEN 'front'
        ELSE 'back'
      END;

      INSERT INTO public.player_matches (
        match_id,
        player_id,
        opponent_id,
        position,
        nine_played,
        player_tee_id,
        opponent_tee_id,
        tee_time,
        created_at,
        updated_at
      ) VALUES (
        p_match_id,
        v_pairing.player1_id,
        v_pairing.player2_id,
        v_pairing.player1_position,
        v_player1_nine,
        v_player1_tee_id,
        v_player2_tee_id,
        v_player1_tee_time,
        now(),
        now()
      );

      INSERT INTO public.player_matches (
        match_id,
        player_id,
        opponent_id,
        position,
        nine_played,
        player_tee_id,
        opponent_tee_id,
        tee_time,
        created_at,
        updated_at
      ) VALUES (
        p_match_id,
        v_pairing.player2_id,
        v_pairing.player1_id,
        v_pairing.player2_position,
        v_player2_nine,
        v_player2_tee_id,
        v_player1_tee_id,
        v_player2_tee_time,
        now(),
        now()
      );

      v_player_matches_created := v_player_matches_created + 2;
    END;
  END LOOP;

  v_result := json_build_object(
    'success', true,
    'match_id', p_match_id,
    'season_id', v_season_id,
    'course_id', v_course_id,
    'player_matches_created', v_player_matches_created,
    'nine_to_play', v_nine_to_play,
    'first_tee_time', p_first_tee_time,
    'tee_time_gap_minutes', p_tee_time_gap_minutes
  );

  RETURN v_result;
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object(
    'success', false,
    'error', SQLERRM,
    'match_id', p_match_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.populate_player_matches_for_match TO authenticated;

CREATE OR REPLACE FUNCTION public.populate_player_matches_for_week(
  p_week_number integer,
  p_season_id uuid DEFAULT NULL,
  p_nine_to_play text DEFAULT NULL,
  p_first_tee_time time DEFAULT NULL,
  p_tee_time_gap_minutes integer DEFAULT 8
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_resolved_season_id uuid;
  v_match_id uuid;
  v_matches_processed integer DEFAULT 0;
  v_total_player_matches_created integer DEFAULT 0;
  v_week_start_date date;
  v_week_end_date date;
  v_result json;
  v_season_type text;
  v_nine_to_play integer;
BEGIN
  v_resolved_season_id := p_season_id;

  IF v_resolved_season_id IS NULL THEN
    SELECT s.id
      INTO v_resolved_season_id
    FROM public.seasons s
    WHERE COALESCE(s.is_active, false) = true
    ORDER BY s.start_date DESC NULLS LAST
    LIMIT 1;
  END IF;

  IF v_resolved_season_id IS NULL THEN
    RAISE EXCEPTION 'No season_id provided and no active season found';
  END IF;

  SELECT s.season_type, s.nine_to_play
    INTO v_season_type, v_nine_to_play
  FROM public.seasons s
  WHERE s.id = v_resolved_season_id;

  v_week_start_date := (
    SELECT (s.start_date + ((p_week_number - 1) || ' weeks')::interval)
    FROM public.seasons s
    WHERE s.id = v_resolved_season_id
  );

  v_week_end_date := v_week_start_date + INTERVAL '6 days';

  FOR v_match_id IN
    SELECT m.id
    FROM public.matches m
    WHERE m.season_id = v_resolved_season_id
      AND m.date >= v_week_start_date
      AND m.date <= v_week_end_date
  LOOP
    DECLARE
      v_match_result json;
    BEGIN
      v_matches_processed := v_matches_processed + 1;

      v_match_result := public.populate_player_matches_for_match(
        v_match_id,
        p_nine_to_play,
        p_first_tee_time,
        p_tee_time_gap_minutes
      );

      IF (v_match_result->>'success')::boolean THEN
        v_total_player_matches_created := v_total_player_matches_created +
          (v_match_result->>'player_matches_created')::integer;
      END IF;
    END;
  END LOOP;

  v_result := json_build_object(
    'success', true,
    'season_id', v_resolved_season_id,
    'week_number', p_week_number,
    'week_start_date', v_week_start_date,
    'week_end_date', v_week_end_date,
    'matches_processed', v_matches_processed,
    'player_matches_created', v_total_player_matches_created,
    'season_type', v_season_type,
    'nine_to_play', v_nine_to_play
  );

  RETURN v_result;
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object(
    'success', false,
    'error', SQLERRM,
    'season_id', v_resolved_season_id,
    'week_number', p_week_number
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.populate_player_matches_for_week TO authenticated;
