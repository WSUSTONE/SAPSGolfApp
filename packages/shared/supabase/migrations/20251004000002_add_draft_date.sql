-- Add draft_date column to drafts table
-- This allows scheduling when the draft should actually occur

ALTER TABLE public.drafts 
ADD COLUMN IF NOT EXISTS draft_date timestamp with time zone DEFAULT NULL;

COMMENT ON COLUMN public.drafts.draft_date IS 
  'Scheduled date/time for the draft. Draft can be initialized earlier but actual picks happen on this date.';

-- Update initialize_draft function to accept draft_date parameter
CREATE OR REPLACE FUNCTION initialize_draft(
  p_season_id uuid,
  p_team_count integer,
  p_draft_date timestamp with time zone DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_draft_id uuid;
  v_team_id uuid;
  v_player_id uuid;
  v_active_count integer;
  v_team_num integer;
  v_captain_ids uuid[];
  v_captain_id uuid;
  v_position integer;
BEGIN
  -- Validate team count
  IF p_team_count NOT IN (8, 12, 16) THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Team count must be 8, 12, or 16'
    );
  END IF;
  
  -- Check for sufficient active players
  SELECT COUNT(*) INTO v_active_count
  FROM players
  WHERE is_active = true;
  
  IF v_active_count < (p_team_count * 6) THEN
    RETURN json_build_object(
      'success', false,
      'error', format('Not enough active players. Need %s but only %s are active.', 
        p_team_count * 6, v_active_count)
    );
  END IF;
  
  -- Check if draft already exists for this season
  IF EXISTS (SELECT 1 FROM drafts WHERE season_id = p_season_id) THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Draft already exists for this season'
    );
  END IF;
  
  -- Create draft record with optional draft_date
  INSERT INTO drafts (
    season_id,
    team_count,
    status,
    current_round,
    current_pick_index,
    snake_direction,
    draft_date
  ) VALUES (
    p_season_id,
    p_team_count,
    'setup',
    1,
    0,
    'forward',
    p_draft_date
  )
  RETURNING id INTO v_draft_id;
  
  -- Create teams
  FOR v_team_num IN 1..p_team_count LOOP
    INSERT INTO teams (season_id, name)
    VALUES (p_season_id, 'Team ' || v_team_num)
    RETURNING id INTO v_team_id;
  END LOOP;
  
  -- Get top players by index for captains (lower index = better player)
  SELECT array_agg(id ORDER BY COALESCE(index, 999))
  INTO v_captain_ids
  FROM (
    SELECT id, index
    FROM players
    WHERE is_active = true
    ORDER BY COALESCE(index, 999) ASC
    LIMIT p_team_count
  ) top_players;
  
  -- Randomly assign captains to teams
  v_captain_ids := (
    SELECT array_agg(id ORDER BY random())
    FROM unnest(v_captain_ids) AS id
  );
  
  -- Assign captains to teams (Position 1)
  v_position := 1;
  FOR v_captain_id IN SELECT unnest(v_captain_ids) LOOP
    -- Get the team_id for this position
    SELECT id INTO v_team_id
    FROM teams
    WHERE season_id = p_season_id
    ORDER BY name
    LIMIT 1 OFFSET (v_position - 1);
    
    -- Assign captain to team
    INSERT INTO team_players (team_id, player_id, position)
    VALUES (v_team_id, v_captain_id, 1);
    
    -- Record draft pick
    INSERT INTO draft_picks (
      draft_id,
      team_id,
      player_id,
      round_number,
      pick_number,
      position_bucket,
      picked_by
    ) VALUES (
      v_draft_id,
      v_team_id,
      v_captain_id,
      1,
      v_position,
      1,
      auth.uid()
    );
    
    v_position := v_position + 1;
  END LOOP;
  
  -- Update draft status to in_progress and advance to round 2
  UPDATE drafts
  SET status = 'in_progress',
      current_round = 2,
      current_pick_index = 0,
      snake_direction = 'forward'
  WHERE id = v_draft_id;
  
  RETURN json_build_object(
    'success', true,
    'draft_id', v_draft_id
  );
EXCEPTION
  WHEN OTHERS THEN
    RETURN json_build_object(
      'success', false,
      'error', SQLERRM
    );
END;
$$;

COMMENT ON FUNCTION initialize_draft IS 
  'Initializes a new draft with teams, captain assignments, and optional draft date. Admin-only operation.';
