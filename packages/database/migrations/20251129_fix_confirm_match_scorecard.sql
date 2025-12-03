-- Fix confirm_match_scorecard to not update non-existent status column on tournament_session_matches
-- Also add points recording when match is completed

CREATE OR REPLACE FUNCTION public.confirm_match_scorecard(
  p_session_match_id uuid,
  p_team_side text,  -- 'home' or 'away'
  p_confirmed_by uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result tournament_match_results%ROWTYPE;
  v_both_confirmed boolean;
  v_tournament_id uuid;
  v_home_points numeric;
  v_away_points numeric;
BEGIN
  -- Get current result
  SELECT * INTO v_result
  FROM tournament_match_results
  WHERE session_match_id = p_session_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Match result not found. Please save scores first.');
  END IF;

  -- Update confirmation for the specified team
  IF p_team_side = 'home' THEN
    UPDATE tournament_match_results
    SET home_confirmed_at = timezone('utc', now()),
        home_confirmed_by = p_confirmed_by,
        updated_at = timezone('utc', now())
    WHERE session_match_id = p_session_match_id;
  ELSIF p_team_side = 'away' THEN
    UPDATE tournament_match_results
    SET away_confirmed_at = timezone('utc', now()),
        away_confirmed_by = p_confirmed_by,
        updated_at = timezone('utc', now())
    WHERE session_match_id = p_session_match_id;
  ELSE
    RETURN jsonb_build_object('success', false, 'error', 'Invalid team_side');
  END IF;

  -- Check if both teams have now confirmed
  SELECT 
    home_confirmed_at IS NOT NULL AND away_confirmed_at IS NOT NULL,
    tournament_id,
    home_team_points,
    away_team_points
  INTO v_both_confirmed, v_tournament_id, v_home_points, v_away_points
  FROM tournament_match_results
  WHERE session_match_id = p_session_match_id;

  -- If both confirmed, mark match as completed and record points
  IF v_both_confirmed THEN
    UPDATE tournament_match_results
    SET status = 'completed',
        completed_at = timezone('utc', now()),
        updated_at = timezone('utc', now())
    WHERE session_match_id = p_session_match_id;

    -- Record player points now that match is confirmed
    -- First delete any existing points for this match, then insert fresh
    DELETE FROM tournament_player_points 
    WHERE session_match_id = p_session_match_id;
    
    INSERT INTO tournament_player_points (
      tournament_id,
      player_id,
      team_id,
      session_match_id,
      points,
      points_source
    )
    SELECT 
      v_tournament_id,
      tpms.player_id,
      tpms.team_id,
      p_session_match_id,
      CASE 
        WHEN tpms.team_side = 'home' THEN v_home_points / NULLIF(
          (SELECT COUNT(*) FROM tournament_player_match_scores WHERE session_match_id = p_session_match_id AND team_side = 'home'), 0
        )
        ELSE v_away_points / NULLIF(
          (SELECT COUNT(*) FROM tournament_player_match_scores WHERE session_match_id = p_session_match_id AND team_side = 'away'), 0
        )
      END,
      'match'
    FROM tournament_player_match_scores tpms
    WHERE tpms.session_match_id = p_session_match_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'team_confirmed', p_team_side,
    'both_confirmed', v_both_confirmed,
    'match_completed', v_both_confirmed
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.confirm_match_scorecard TO authenticated;
