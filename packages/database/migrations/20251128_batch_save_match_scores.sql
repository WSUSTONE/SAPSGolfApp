-- Batch save all match scores in a single transaction for performance
-- Replaces ~80+ individual upserts with one RPC call

CREATE OR REPLACE FUNCTION public.save_match_scores(
  p_session_match_id uuid,
  p_tournament_id uuid,
  p_match_format text,
  p_handicap_format text,
  p_home_team_id uuid,
  p_away_team_id uuid,
  p_player_scores jsonb,  -- Array of player score objects
  p_hole_scores jsonb,    -- Array of hole score objects
  p_match_result jsonb    -- Match result object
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
BEGIN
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
    (ps->>'adjusted_handicap')::integer,
    (ps->>'adjustment_percentage')::numeric,
    (ps->>'course_handicap')::integer,
    (ps->>'tee_id')::uuid,
    ps->>'tee_name',
    (ps->>'tee_slope')::integer,
    (ps->>'tee_rating')::numeric,
    (ps->>'gross_total')::integer,
    (ps->>'net_total')::integer,
    0
  FROM jsonb_array_elements(p_player_scores) AS ps
  ON CONFLICT (session_match_id, player_id) 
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
    updated_at = timezone('utc', now());

  -- 2. Upsert all hole scores in bulk
  INSERT INTO tournament_hole_scores (
    tournament_id,
    session_match_id,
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
    p_tournament_id,
    p_session_match_id,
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

  -- 3. Upsert match result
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
    status,
    completed_at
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
    'completed',
    timezone('utc', now())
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
    status = EXCLUDED.status,
    completed_at = EXCLUDED.completed_at,
    updated_at = timezone('utc', now())
  RETURNING id INTO v_result_id;

  -- 4. Upsert player points for each player
  INSERT INTO tournament_player_points (
    tournament_id,
    team_id,
    player_id,
    session_match_id,
    points_source,
    points,
    metadata
  )
  SELECT 
    p_tournament_id,
    (ps->>'team_id')::uuid,
    (ps->>'player_id')::uuid,
    p_session_match_id,
    'team',
    CASE 
      WHEN ps->>'team_side' = 'home' THEN v_home_points
      ELSE v_away_points
    END,
    jsonb_build_object(
      'match_format', p_match_format,
      'gross_total', (ps->>'gross_total')::integer,
      'net_total', (ps->>'net_total')::integer
    )
  FROM jsonb_array_elements(p_player_scores) AS ps
  ON CONFLICT (tournament_id, player_id, session_match_id, points_source)
  DO UPDATE SET
    team_id = EXCLUDED.team_id,
    points = EXCLUDED.points,
    metadata = EXCLUDED.metadata,
    updated_at = timezone('utc', now());

  -- Return summary
  RETURN jsonb_build_object(
    'success', true,
    'result_id', v_result_id,
    'players_saved', jsonb_array_length(p_player_scores),
    'holes_saved', jsonb_array_length(p_hole_scores),
    'home_points', v_home_points,
    'away_points', v_away_points
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object(
    'success', false,
    'error', SQLERRM,
    'detail', SQLSTATE
  );
END;
$$;

-- Grant execute to authenticated users
GRANT EXECUTE ON FUNCTION public.save_match_scores TO authenticated;

COMMENT ON FUNCTION public.save_match_scores IS 
'Batch saves all match scores (player totals, hole-by-hole, match result, and player points) in a single transaction. 
Replaces 80+ individual API calls with one RPC call for significant performance improvement.';
