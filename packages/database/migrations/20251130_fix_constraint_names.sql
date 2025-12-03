-- Fix constraint name mismatch for tournament_player_match_scores
-- The save_match_scores function expects 'tournament_player_match_scores_unique_session'
-- but the original schema created it as 'tournament_player_match_scores_unique'

-- Rename the existing constraint to match what the function expects
ALTER TABLE public.tournament_player_match_scores 
  DROP CONSTRAINT IF EXISTS tournament_player_match_scores_unique;

ALTER TABLE public.tournament_player_match_scores 
  DROP CONSTRAINT IF EXISTS tournament_player_match_scores_unique_session;

-- Create the constraint with the expected name
ALTER TABLE public.tournament_player_match_scores
  ADD CONSTRAINT tournament_player_match_scores_unique_session 
  UNIQUE (session_match_id, player_id);

-- Also ensure tournament_hole_scores has the correct constraint name
ALTER TABLE public.tournament_hole_scores 
  DROP CONSTRAINT IF EXISTS tournament_hole_scores_unique;

ALTER TABLE public.tournament_hole_scores 
  DROP CONSTRAINT IF EXISTS tournament_hole_scores_unique_session;

-- Create the constraint with the expected name (session_match_id, player_id, hole_number, is_team_score)
ALTER TABLE public.tournament_hole_scores
  ADD CONSTRAINT tournament_hole_scores_unique_session 
  UNIQUE (session_match_id, player_id, hole_number, is_team_score);

-- Replace the ROUND constraint with a partial unique index so NULL session rows don't conflict
ALTER TABLE public.tournament_hole_scores 
  DROP CONSTRAINT IF EXISTS tournament_hole_scores_unique_round;

CREATE UNIQUE INDEX IF NOT EXISTS tournament_hole_scores_unique_round_idx
  ON public.tournament_hole_scores(tournament_round_id, player_id, hole_number)
  WHERE tournament_round_id IS NOT NULL;

-- Also ensure tournament_player_points has the correct constraint
-- Note: The column is 'points_source' not 'points_type'
ALTER TABLE public.tournament_player_points 
  DROP CONSTRAINT IF EXISTS tournament_player_points_unique_match;

ALTER TABLE public.tournament_player_points 
  DROP CONSTRAINT IF EXISTS tournament_player_points_match_unique;

ALTER TABLE public.tournament_player_points
  ADD CONSTRAINT tournament_player_points_unique_match 
  UNIQUE (tournament_id, player_id, session_match_id, points_source);

COMMENT ON CONSTRAINT tournament_player_match_scores_unique_session ON public.tournament_player_match_scores IS 
  'Ensures one score record per player per session match';

COMMENT ON CONSTRAINT tournament_hole_scores_unique_session ON public.tournament_hole_scores IS 
  'Ensures one hole score per player per hole per session match';

COMMENT ON CONSTRAINT tournament_player_points_unique_match ON public.tournament_player_points IS 
  'Ensures one points record per player per match per points type';

-- ============================================================================
-- Fix save_match_scores function to use correct column names
-- The function was using 'points_type' and 'points_earned' but table has 'points_source' and 'points'
-- ============================================================================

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
    'pending_confirmation'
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
      points,
      points_source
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
      'team'
    FROM jsonb_array_elements(p_player_scores) AS ps
    ON CONFLICT ON CONSTRAINT tournament_player_points_unique_match
    DO UPDATE SET
      points = EXCLUDED.points,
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

COMMENT ON FUNCTION public.save_match_scores IS 
'Batch saves all match scores in a single transaction. Sets status to pending_confirmation until both teams confirm.';
