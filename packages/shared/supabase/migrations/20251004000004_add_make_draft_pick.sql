-- Function to make a draft pick and advance the draft
CREATE OR REPLACE FUNCTION make_draft_pick(
  p_draft_id uuid,
  p_team_id uuid,
  p_player_id uuid,
  p_picked_by uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_draft_status text;
  v_current_round integer;
  v_current_pick_index integer;
  v_snake_direction text;
  v_team_count integer;
  v_current_team_id uuid;
  v_position_bucket integer;
  v_total_picks integer;
  v_draft_completed boolean := false;
BEGIN
  -- Get draft info
  SELECT status, current_round, current_pick_index, snake_direction, team_count
  INTO v_draft_status, v_current_round, v_current_pick_index, v_snake_direction, v_team_count
  FROM drafts
  WHERE id = p_draft_id;

  -- Validate draft is in progress
  IF v_draft_status != 'in_progress' THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Draft is not in progress'
    );
  END IF;

  -- Determine current team based on pick order
  WITH ordered_teams AS (
    SELECT id, ROW_NUMBER() OVER (ORDER BY created_at) - 1 AS team_index
    FROM teams
    WHERE season_id = (SELECT season_id FROM drafts WHERE id = p_draft_id)
  )
  SELECT id INTO v_current_team_id
  FROM ordered_teams
  WHERE team_index = CASE 
    WHEN v_snake_direction = 'forward' THEN v_current_pick_index
    ELSE (v_team_count - 1 - v_current_pick_index)
  END;

  -- Validate it's this team's turn
  IF v_current_team_id != p_team_id THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Not this team''s turn to pick'
    );
  END IF;

  -- Determine position bucket based on player's rank among ALL active players
  -- This ensures buckets stay fixed regardless of which players have been drafted
  WITH all_players_ranked AS (
    SELECT 
      id,
      CEILING(ROW_NUMBER() OVER (ORDER BY index ASC)::numeric / v_team_count) AS bucket
    FROM players
    WHERE is_active = true
  )
  SELECT bucket INTO v_position_bucket
  FROM all_players_ranked
  WHERE id = p_player_id;

  -- Validate team hasn't already picked from this bucket
  IF EXISTS (
    SELECT 1 
    FROM draft_picks 
    WHERE draft_id = p_draft_id 
      AND team_id = p_team_id 
      AND position_bucket = v_position_bucket
  ) THEN
    RETURN json_build_object(
      'success', false,
      'error', format('Team has already picked from bucket %s', v_position_bucket)
    );
  END IF;

  -- Insert the pick
  INSERT INTO draft_picks (
    draft_id,
    team_id,
    player_id,
    round_number,
    pick_number,
    position_bucket,
    picked_by
  ) VALUES (
    p_draft_id,
    p_team_id,
    p_player_id,
    v_current_round,
    (v_current_round - 1) * v_team_count + v_current_pick_index + 1,
    v_position_bucket,
    p_picked_by
  );

  -- Advance draft state
  v_current_pick_index := v_current_pick_index + 1;

  -- Check if we need to advance to next round
  IF v_current_pick_index >= v_team_count THEN
    v_current_pick_index := 0;
    v_current_round := v_current_round + 1;
    
    -- Toggle snake direction for next round
    IF v_snake_direction = 'forward' THEN
      v_snake_direction := 'reverse';
    ELSE
      v_snake_direction := 'forward';
    END IF;
  END IF;

  -- Check if draft is complete (6 rounds done)
  IF v_current_round > 6 THEN
    v_draft_completed := true;
    
    UPDATE drafts
    SET 
      status = 'completed',
      current_round = 6,
      current_pick_index = v_team_count - 1,
      updated_at = now()
    WHERE id = p_draft_id;
  ELSE
    UPDATE drafts
    SET 
      current_round = v_current_round,
      current_pick_index = v_current_pick_index,
      snake_direction = v_snake_direction,
      updated_at = now()
    WHERE id = p_draft_id;
  END IF;

  RETURN json_build_object(
    'success', true,
    'draft_completed', v_draft_completed
  );
END;
$$;

COMMENT ON FUNCTION make_draft_pick IS 
  'Makes a draft pick, validates turn order, and advances draft state with snake draft logic';
