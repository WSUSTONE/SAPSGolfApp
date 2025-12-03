-- Add scorecard confirmation tracking to tournament_match_results
-- Both teams must confirm their scores before match is finalized

-- Add confirmation columns
ALTER TABLE public.tournament_match_results
  ADD COLUMN IF NOT EXISTS home_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS home_confirmed_by uuid REFERENCES public.players(id),
  ADD COLUMN IF NOT EXISTS away_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS away_confirmed_by uuid REFERENCES public.players(id);

-- Add index for finding unconfirmed matches
CREATE INDEX IF NOT EXISTS idx_match_results_pending_confirmation 
  ON public.tournament_match_results (tournament_id, status) 
  WHERE status != 'completed';

-- Function to confirm a team's scorecard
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
BEGIN
  -- Get current result
  SELECT * INTO v_result
  FROM tournament_match_results
  WHERE session_match_id = p_session_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Match result not found');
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
    home_confirmed_at IS NOT NULL AND away_confirmed_at IS NOT NULL
  INTO v_both_confirmed
  FROM tournament_match_results
  WHERE session_match_id = p_session_match_id;

  -- If both confirmed, mark match as completed
  IF v_both_confirmed THEN
    UPDATE tournament_match_results
    SET status = 'completed',
        completed_at = timezone('utc', now()),
        updated_at = timezone('utc', now())
    WHERE session_match_id = p_session_match_id;

    -- Also update the session match status
    UPDATE tournament_session_matches
    SET status = 'completed',
        updated_at = timezone('utc', now())
    WHERE id = p_session_match_id;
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

COMMENT ON FUNCTION public.confirm_match_scorecard IS 
'Confirms a team''s scorecard for a match. When both teams confirm, the match is marked as completed.';
