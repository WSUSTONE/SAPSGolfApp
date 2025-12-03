-- Fix save_match_scores to use 'pending_confirmation' status instead of 'completed'
-- This allows the confirmation flow to work properly

-- First, update the check constraint to allow 'pending_confirmation' status
ALTER TABLE tournament_match_results DROP CONSTRAINT IF EXISTS tournament_match_results_status_check;
ALTER TABLE tournament_match_results ADD CONSTRAINT tournament_match_results_status_check 
  CHECK (status IN ('scheduled', 'in_progress', 'pending_confirmation', 'completed', 'cancelled'));

CREATE OR REPLACE FUNCTION public.save_match_scores(
  p_session_match_id uuid,
  p_tournament_id uuid,
  p_match_format text,
  p_handicap_format text,
  p_home_team_id uuid,
  p_away_team_id uuid,
  p_player_scores jsonb,
  p_hole_scores jsonb,
  p_match_result jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_score jsonb;
  v_hole_score jsonb;
  v_home_points numeric;
  v_away_points numeric;
  v_result_id uuid;
  v_existing_status text;
BEGIN
  -- Check if result already exists and get current status
  SELECT status INTO v_existing_status
  FROM tournament_match_results
  WHERE session_match_id = p_session_match_id;

  -- 1. Upsert all player match scores in bulk
  INSERT INTO tournament_player_match_scores (
    session_match_id,
    tournament_id,
    player_id,
    tournament_player_id,
    team_id,
    team_side,
    handicap_index,
    adjusted_handicap,
    adjustment_percentage,
    course_handicap,
    tee_id,
    tee_name,
    tee_slope,
    tee_rating,
    gross_total,
    net_total,
    points_earned
  )
  SELECT 
    p_session_match_id,
    p_tournament_id,
    (ps->>'player_id')::uuid,
    (ps->>'tournament_player_id')::uuid,
    (ps->>'team_id')::uuid,
    ps->>'team_side',
    (ps->>'handicap_index')::numeric,
    (ps->>'adjusted_handicap')::numeric,
    (ps->>'adjustment_percentage')::numeric,
    (ps->>'course_handicap')::integer,
    (ps->>'tee_id')::uuid,
    ps->>'tee_name',
    (ps->>'tee_slope')::numeric,
    (ps->>'tee_rating')::numeric,
    (ps->>'gross_total')::integer,
    (ps->>'net_total')::integer,
    (ps->>'points_earned')::numeric
  FROM jsonb_array_elements(p_player_scores) AS ps
  ON CONFLICT ON CONSTRAINT tournament_player_match_scores_unique_session
  DO UPDATE SET
    tournament_player_id = EXCLUDED.tournament_player_id,
    team_id = EXCLUDED.team_id,
    team_side = EXCLUDED.team_side,
    handicap_index = EXCLUDED.handicap_index,
    adjusted_handicap = EXCLUDED.adjusted_handicap,
    adjustment_percentage = EXCLUDED.adjustment_percentage,
    course_handicap = EXCLUDED.course_handicap,
    tee_id = EXCLUDED.tee_id,
    tee_name = EXCLUDED.tee_name,
    tee_slope = EXCLUDED.tee_slope,
    tee_rating = EXCLUDED.tee_rating,
    gross_total = EXCLUDED.gross_total,
    net_total = EXCLUDED.net_total,
    points_earned = EXCLUDED.points_earned,
    updated_at = timezone('utc', now());

  -- 2. Upsert all hole scores in bulk
  INSERT INTO tournament_hole_scores (
    session_match_id,
    tournament_id,
    player_id,
    tournament_player_id,
    team_id,
    team_side,
    hole_number,
    gross_score,
    net_score,
    strokes_received,
    is_team_score
  )
  SELECT 
    p_session_match_id,
    p_tournament_id,
    (hs->>'player_id')::uuid,
    (hs->>'tournament_player_id')::uuid,
    (hs->>'team_id')::uuid,
    hs->>'team_side',
    (hs->>'hole_number')::integer,
    (hs->>'gross_score')::integer,
    (hs->>'net_score')::integer,
    (hs->>'strokes_received')::integer,
    COALESCE((hs->>'is_team_score')::boolean, false)
  FROM jsonb_array_elements(p_hole_scores) AS hs
  ON CONFLICT ON CONSTRAINT tournament_hole_scores_unique_session
  DO UPDATE SET
    tournament_player_id = EXCLUDED.tournament_player_id,
    team_id = EXCLUDED.team_id,
    team_side = EXCLUDED.team_side,
    gross_score = EXCLUDED.gross_score,
    net_score = EXCLUDED.net_score,
    strokes_received = EXCLUDED.strokes_received,
    updated_at = timezone('utc', now());

  -- 3. Upsert match result - use 'pending_confirmation' for new results, preserve existing status
  v_home_points := COALESCE((p_match_result->>'home_team_points')::numeric, 0);
  v_away_points := COALESCE((p_match_result->>'away_team_points')::numeric, 0);

  INSERT INTO tournament_match_results (
    session_match_id,
    tournament_id,
    match_format,
    handicap_format,
    home_team_id,
    home_team_gross,
    home_team_net,
    home_team_handicap,
    away_team_id,
    away_team_gross,
    away_team_net,
    away_team_handicap,
    winning_team_id,
    home_team_points,
    away_team_points,
    points_available,
    status
  )
  VALUES (
    p_session_match_id,
    p_tournament_id,
    p_match_format,
    p_handicap_format,
    p_home_team_id,
    (p_match_result->>'home_team_gross')::integer,
    (p_match_result->>'home_team_net')::integer,
    (p_match_result->>'home_team_handicap')::integer,
    p_away_team_id,
    (p_match_result->>'away_team_gross')::integer,
    (p_match_result->>'away_team_net')::integer,
    (p_match_result->>'away_team_handicap')::integer,
    (p_match_result->>'winning_team_id')::uuid,
    v_home_points,
    v_away_points,
    COALESCE((p_match_result->>'points_available')::numeric, 1),
    'pending_confirmation'  -- Changed from 'completed' to require confirmation
  )
  ON CONFLICT (session_match_id)
  DO UPDATE SET
    home_team_gross = EXCLUDED.home_team_gross,
    home_team_net = EXCLUDED.home_team_net,
    away_team_gross = EXCLUDED.away_team_gross,
    away_team_net = EXCLUDED.away_team_net,
    winning_team_id = EXCLUDED.winning_team_id,
    home_team_points = EXCLUDED.home_team_points,
    away_team_points = EXCLUDED.away_team_points,
    -- Don't change status if already completed
    status = CASE 
      WHEN tournament_match_results.status = 'completed' THEN 'completed'
      ELSE 'pending_confirmation'
    END,
    updated_at = timezone('utc', now())
  RETURNING id INTO v_result_id;

  -- 4. Upsert player points for each player (only if match is completed)
  -- Skip points recording for pending_confirmation status
  IF v_existing_status = 'completed' THEN
    INSERT INTO tournament_player_points (
      tournament_id,
      player_id,
      tournament_player_id,
      team_id,
      session_match_id,
      points_earned,
      points_type
    )
    SELECT 
      p_tournament_id,
      (ps->>'player_id')::uuid,
      (ps->>'tournament_player_id')::uuid,
      (ps->>'team_id')::uuid,
      p_session_match_id,
      CASE 
        WHEN ps->>'team_side' = 'home' THEN v_home_points / NULLIF(
          (SELECT COUNT(*) FROM jsonb_array_elements(p_player_scores) x WHERE x->>'team_side' = 'home'), 0
        )
        ELSE v_away_points / NULLIF(
          (SELECT COUNT(*) FROM jsonb_array_elements(p_player_scores) x WHERE x->>'team_side' = 'away'), 0
        )
      END,
      'match'
    FROM jsonb_array_elements(p_player_scores) AS ps
    ON CONFLICT ON CONSTRAINT tournament_player_points_unique_match
    DO UPDATE SET
      points_earned = EXCLUDED.points_earned,
      updated_at = timezone('utc', now());
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'result_id', v_result_id,
    'status', CASE WHEN v_existing_status = 'completed' THEN 'completed' ELSE 'pending_confirmation' END
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object(
    'success', false,
    'error', SQLERRM
  );
END;
$$;

-- Also update existing 'completed' results that have no confirmations to 'pending_confirmation'
UPDATE tournament_match_results
SET status = 'pending_confirmation'
WHERE status = 'completed'
  AND home_confirmed_at IS NULL
  AND away_confirmed_at IS NULL;

COMMENT ON FUNCTION public.save_match_scores IS 
'Batch saves all match scores in a single transaction. Sets status to pending_confirmation until both teams confirm.';
