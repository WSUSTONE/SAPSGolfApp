-- Drop existing functions first to avoid overload conflicts
DROP FUNCTION IF EXISTS insert_tournament_session_match(uuid, uuid, uuid, integer, uuid, uuid, text, uuid, numeric, jsonb);
DROP FUNCTION IF EXISTS update_tournament_session_match(uuid, integer, uuid, uuid, text, uuid, numeric, jsonb);

-- Update insert_tournament_session_match to include tee_time parameter
CREATE OR REPLACE FUNCTION insert_tournament_session_match(
  p_tournament_id uuid,
  p_tournament_day_id uuid,
  p_tournament_session_id uuid,
  p_sequence_number integer,
  p_home_team_id uuid,
  p_away_team_id uuid,
  p_match_format text,
  p_course_id uuid DEFAULT NULL,
  p_points_per_match numeric DEFAULT 1,
  p_tee_time time DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS tournament_session_matches
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_result tournament_session_matches;
BEGIN
  INSERT INTO tournament_session_matches (
    tournament_id,
    tournament_day_id,
    tournament_session_id,
    sequence_number,
    home_team_id,
    away_team_id,
    match_format,
    course_id,
    points_per_match,
    tee_time,
    metadata
  ) VALUES (
    p_tournament_id,
    p_tournament_day_id,
    p_tournament_session_id,
    p_sequence_number,
    p_home_team_id,
    p_away_team_id,
    p_match_format,
    p_course_id,
    p_points_per_match,
    p_tee_time,
    p_metadata
  )
  RETURNING * INTO v_result;
  
  RETURN v_result;
END;
$$;

-- Update update_tournament_session_match to include tee_time parameter
CREATE OR REPLACE FUNCTION update_tournament_session_match(
  p_id uuid,
  p_sequence_number integer DEFAULT NULL,
  p_home_team_id uuid DEFAULT NULL,
  p_away_team_id uuid DEFAULT NULL,
  p_match_format text DEFAULT NULL,
  p_course_id uuid DEFAULT NULL,
  p_points_per_match numeric DEFAULT NULL,
  p_tee_time time DEFAULT NULL,
  p_metadata jsonb DEFAULT NULL
)
RETURNS tournament_session_matches
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_result tournament_session_matches;
BEGIN
  UPDATE tournament_session_matches
  SET
    sequence_number = COALESCE(p_sequence_number, sequence_number),
    home_team_id = COALESCE(p_home_team_id, home_team_id),
    away_team_id = COALESCE(p_away_team_id, away_team_id),
    match_format = COALESCE(p_match_format, match_format),
    course_id = COALESCE(p_course_id, course_id),
    points_per_match = COALESCE(p_points_per_match, points_per_match),
    tee_time = COALESCE(p_tee_time, tee_time),
    metadata = COALESCE(p_metadata, metadata),
    updated_at = now()
  WHERE id = p_id
  RETURNING * INTO v_result;
  
  RETURN v_result;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION insert_tournament_session_match(uuid, uuid, uuid, integer, uuid, uuid, text, uuid, numeric, time, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION update_tournament_session_match(uuid, integer, uuid, uuid, text, uuid, numeric, time, jsonb) TO authenticated;
