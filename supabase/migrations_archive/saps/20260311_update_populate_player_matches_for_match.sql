-- =============================================================================
-- Update populate_player_matches_for_match to use flexible season tee mappings
-- This replaces hardcoded tee name logic with the new season_tee_mappings system
-- =============================================================================

-- Drop any existing versions to avoid signature conflicts
DROP FUNCTION IF EXISTS public.populate_player_matches_for_match CASCADE;
DROP FUNCTION IF EXISTS public.populate_player_matches_for_week CASCADE;

-- Create the updated populate_player_matches_for_match function with flexible tee mappings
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
  v_match RECORD;
  v_season_id uuid;
  v_course_id uuid;
  v_nine_to_play integer DEFAULT 9;
  v_nine_mode text := COALESCE(NULLIF(lower(p_nine_to_play), ''), 'mixed');
  v_tee_time_counter integer DEFAULT 0;
  v_result json;
  v_player_matches_created integer DEFAULT 0;
  v_session_id uuid;
BEGIN
  -- Get match details
  SELECT m.* INTO v_match
    FROM public.matches m
   WHERE m.id = p_match_id;
   
  IF v_match IS NULL THEN
    RAISE EXCEPTION 'Match not found: %', p_match_id;
  END IF;
  
  v_season_id := v_match.season_id;
  v_course_id := v_match.course_id;
  
  -- Determine nine_to_play from season or match
  SELECT s.nine_to_play INTO v_nine_to_play
    FROM public.seasons s
   WHERE s.id = v_season_id
   LIMIT 1;
   
  IF v_nine_to_play IS NULL THEN
    v_nine_to_play := 9; -- default
  END IF;
  
  -- Create session for this match if not exists
  SELECT id INTO v_session_id
    FROM public.match_sessions
   WHERE match_id = p_match_id
   LIMIT 1;
   
  IF v_session_id IS NULL THEN
    INSERT INTO public.match_sessions (match_id, session_date, session_time, nine_holes)
    VALUES (p_match_id, v_match.date, COALESCE(p_first_tee_time, '08:00:00'), v_nine_to_play)
    RETURNING id INTO v_session_id;
  END IF;
  
  -- Delete existing player_matches for this match to avoid duplicates
  DELETE FROM public.player_matches WHERE match_id = p_match_id;
  
  -- Process team pairings and create player matches
  FOR v_match IN 
    SELECT 
      t1.id as team1_id,
      t1.name as team1_name,
      t2.id as team2_id,
      t2.name as team2_name,
      tp1.player_id as player1_id,
      tp1.position as player1_position,
      p1.name as player1_name,
      tp2.player_id as player2_id,
      tp2.position as player2_position,
      p2.name as player2_name
    FROM public.matches m
    JOIN public.team_match_pairs tmp ON tmp.match_id = m.id
    JOIN public.teams t1 ON t1.id = tmp.team1_id
    JOIN public.teams t2 ON t2.id = tmp.team2_id
    JOIN public.team_players tp1 ON tp1.team_id = t1.id
    JOIN public.team_players tp2 ON tp2.team_id = t2.id
    JOIN public.players p1 ON p1.id = tp1.player_id
    JOIN public.players p2 ON p2.id = tp2.player_id
    WHERE m.id = p_match_id
      AND tp1.position = tp2.position  -- Match same positions
    ORDER BY LEAST(t1.id, t2.id), t1.id, tp1.position
  LOOP
    -- Get tee for player1 using new flexible mapping
    DECLARE
      v_player1_tee_id uuid;
      v_player2_tee_id uuid;
      v_player1_tee_time time;
      v_player2_tee_time time;
    BEGIN
      -- Get tee for player 1
      v_player1_tee_id := public.get_player_tee_for_match(
        v_match.player1_id, 
        v_season_id, 
        v_course_id, 
        v_match.player1_position
      );
      
      -- Get tee for player 2
      v_player2_tee_id := public.get_player_tee_for_match(
        v_match.player2_id, 
        v_season_id, 
        v_course_id, 
        v_match.player2_position
      );
      
      -- Calculate tee times
      IF p_first_tee_time IS NOT NULL THEN
        v_player1_tee_time := (
          p_first_tee_time::time + (v_tee_time_counter * p_tee_time_gap_minutes || ' minutes')::interval
        )::time;
        v_player2_tee_time := (
          p_first_tee_time::time + ((v_tee_time_counter + 1) * p_tee_time_gap_minutes || ' minutes')::interval
        )::time;
        v_tee_time_counter := v_tee_time_counter + 2;
      END IF;
      
      -- Insert player match for player 1
      INSERT INTO public.player_matches (
        match_id, player_id, opponent_id, position, nine_played,
        player_tee_id, opponent_tee_id, tee_time, created_at, updated_at
      ) VALUES (
        p_match_id,
        v_match.player1_id,
        v_match.player2_id,
        v_match.player1_position,
        CASE
          WHEN v_nine_mode = 'front' THEN 'front'
          WHEN v_nine_mode = 'back' THEN 'back'
          WHEN v_match.player1_position <= 3 THEN 'front'
          ELSE 'back'
        END,
        v_player1_tee_id,
        v_player2_tee_id,
        v_player1_tee_time,
        now(),
        now()
      );
      
      -- Insert player match for player 2
      INSERT INTO public.player_matches (
        match_id, player_id, opponent_id, position, nine_played,
        player_tee_id, opponent_tee_id, tee_time, created_at, updated_at
      ) VALUES (
        p_match_id,
        v_match.player2_id,
        v_match.player1_id,
        v_match.player2_position,
        CASE
          WHEN v_nine_mode = 'front' THEN 'front'
          WHEN v_nine_mode = 'back' THEN 'back'
          WHEN v_match.player2_position <= 3 THEN 'front'
          ELSE 'back'
        END,
        v_player2_tee_id,
        v_player1_tee_id,
        v_player2_tee_time,
        now(),
        now()
      );
      
      v_player_matches_created := v_player_matches_created + 2;
    END;
  END LOOP;
  
  -- Build result JSON
  v_result := json_build_object(
    'success', true,
    'match_id', p_match_id,
    'season_id', v_season_id,
    'course_id', v_course_id,
    'session_id', v_session_id,
    'player_matches_created', v_player_matches_created,
    'nine_to_play', v_nine_to_play,
    'first_tee_time', COALESCE(p_first_tee_time, '08:00:00'),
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

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.populate_player_matches_for_match TO authenticated;

-- Update populate_player_matches_for_week to use the new function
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

  -- Get season info
  SELECT s.season_type, s.nine_to_play INTO v_season_type, v_nine_to_play
    FROM public.seasons s
   WHERE s.id = v_resolved_season_id;
   
  -- Calculate week dates
  v_week_start_date := (
    SELECT (s.start_date + ((p_week_number - 1) || ' weeks')::interval)
    FROM public.seasons s
   WHERE s.id = v_resolved_season_id
  );
  v_week_end_date := v_week_start_date + INTERVAL '6 days';
  
  -- Process each match in the week
  FOR v_match_id IN 
    SELECT id FROM public.matches 
    WHERE season_id = v_resolved_season_id 
      AND date >= v_week_start_date 
      AND date <= v_week_end_date
  LOOP
    v_matches_processed := v_matches_processed + 1;

    DECLARE
      v_match_result json;
    BEGIN
      -- Call the updated populate_player_matches_for_match function
      v_match_result := public.populate_player_matches_for_match(
        v_match_id,
        p_nine_to_play,
        p_first_tee_time,
        p_tee_time_gap_minutes
      );
      
      -- Add to total if successful
      IF (v_match_result->>'success')::boolean THEN
        v_total_player_matches_created := v_total_player_matches_created + 
          (v_match_result->>'player_matches_created')::integer;
      END IF;
    END;
  END LOOP;
  
  -- Build result JSON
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

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.populate_player_matches_for_week TO authenticated;
