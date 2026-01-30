-- Update the schedule_draft function to also create teams and assign captains
-- This allows the draft board to be populated and editable before the draft starts

-- Drop the existing function
DROP FUNCTION IF EXISTS public.schedule_draft(UUID, INTEGER, TIMESTAMPTZ);

-- Create the enhanced schedule_draft function
CREATE OR REPLACE FUNCTION public.schedule_draft(
  p_season_id UUID,
  p_team_count INTEGER,
  p_draft_date TIMESTAMPTZ
)
RETURNS JSON AS $$
DECLARE
  v_draft_id UUID;
  v_season_exists BOOLEAN;
  v_active_players_count INTEGER;
  v_required_players INTEGER;
  v_result JSON;
  v_captain_players RECORD;
  v_team_counter INTEGER := 1;
  v_random_order INTEGER[];
BEGIN
  -- Debug logging
  RAISE LOG '🚀 schedule_draft called: season_id=%, team_count=%, draft_date=%', p_season_id, p_team_count, p_draft_date;
  
  -- Validate team count
  IF p_team_count NOT IN (8, 12, 16) THEN
    RAISE LOG '❌ Invalid team count: %', p_team_count;
    RETURN json_build_object('success', false, 'error', 'Team count must be 8, 12, or 16');
  END IF;
  RAISE LOG '✅ Team count validation passed: %', p_team_count;

  -- Check if season exists and is active
  SELECT EXISTS(
    SELECT 1 FROM seasons 
    WHERE id = p_season_id AND is_active = true
  ) INTO v_season_exists;
  
  IF NOT v_season_exists THEN
    RAISE LOG '❌ Season not found or not active: %', p_season_id;
    RETURN json_build_object('success', false, 'error', 'Season not found or not active');
  END IF;
  RAISE LOG '✅ Season validation passed: %', p_season_id;

  -- Check if draft already exists for this season
  IF EXISTS(
    SELECT 1 FROM drafts 
    WHERE season_id = p_season_id 
    AND status NOT IN ('cancelled', 'completed')
  ) THEN
    RAISE LOG '❌ Draft already exists for season: %', p_season_id;
    RETURN json_build_object('success', false, 'error', 'Draft already exists for this season');
  END IF;
  RAISE LOG '✅ No existing draft found for season: %', p_season_id;

  -- Check sufficient active players
  SELECT COUNT(*) INTO v_active_players_count
  FROM players
  WHERE is_active = true;
  
  v_required_players := p_team_count * 6;
  
  RAISE LOG '👥 Active players: %, Required: %', v_active_players_count, v_required_players;
  
  IF v_active_players_count < v_required_players THEN
    RAISE LOG '❌ Insufficient active players: need %, have %', v_required_players, v_active_players_count;
    RETURN json_build_object(
      'success', false, 
      'error', 'Insufficient active players: need ' || v_required_players || ', have ' || v_active_players_count
    );
  END IF;
  RAISE LOG '✅ Sufficient active players available';

  -- Create draft record in scheduled state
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
    'scheduled',
    1,
    0,
    'forward',
    p_draft_date
  ) RETURNING id INTO v_draft_id;
  
  RAISE LOG '✅ Draft record created: id=%', v_draft_id;

  -- Create teams with default names
  FOR v_team_counter IN 1..p_team_count LOOP
    INSERT INTO teams (
      season_id,
      name,
      created_at
    ) VALUES (
      p_season_id,
      'Team ' || v_team_counter,
      NOW()
    );
  END LOOP;
  RAISE LOG '✅ Created % teams', p_team_count;

  -- Get top players by index to be captains
  WITH top_players AS (
    SELECT id, name, "index"
    FROM players
    WHERE is_active = true
    ORDER BY 
      CASE 
        WHEN "index" IS NOT NULL THEN 0 
        ELSE 1 
      END,
      "index" ASC,
      name ASC
    LIMIT p_team_count
  )
  SELECT array_agg(id) INTO v_random_order
  FROM top_players;

  RAISE LOG '✅ Found % eligible captains', array_length(v_random_order, 1);

  -- Randomize the captain assignment
  SELECT array_agg(idx) INTO v_random_order
  FROM (
    SELECT idx, row_number() OVER (ORDER BY random()) as rn
    FROM unnest(v_random_order) WITH ORDINALITY AS t(idx, ord)
  ) t
  ORDER BY rn;

  RAISE LOG '✅ Captain order randomized: %', v_random_order;

  -- Assign captains to teams (Position 1)
  FOR v_captain_players IN 
    SELECT id, name, team_number
    FROM unnest(v_random_order) WITH ORDINALITY AS t(player_id, team_number)
    JOIN players p ON p.id = t.player_id
    ORDER BY team_number
  LOOP
    -- Get the team ID for this captain using team_number (1-based)
    DECLARE
      v_team_id UUID;
    BEGIN
      SELECT id INTO v_team_id
      FROM teams
      WHERE season_id = p_season_id
      ORDER BY created_at
      LIMIT 1 OFFSET (v_captain_players.team_number - 1);
      
      RAISE LOG '👤 Assigning captain % (id: %) to team % (position 1, team_id: %)', v_captain_players.name, v_captain_players.id, v_captain_players.team_number, v_team_id;
      RAISE LOG '🔍 Data types - captain_id: %, team_id: %, position: %, team_number: %', 
                   pg_typeof(v_captain_players.id), pg_typeof(v_team_id), pg_typeof(1), pg_typeof(v_captain_players.team_number);
      
      -- Assign captain to team (Position 1)
      INSERT INTO team_players (
        team_id,
        player_id,
        position,
        created_at
      ) VALUES (
        v_team_id,
        v_captain_players.id,
        1,
        NOW()
      );

      RAISE LOG '✅ Successfully inserted captain assignment';

      -- Create draft pick record for captain assignment
      RAISE LOG '📝 Creating draft pick for captain assignment';
      RAISE LOG '🔍 Draft pick data types - draft_id: %, team_id: %, player_id: %, round_number: %, pick_number: %, position_bucket: %', 
                   pg_typeof(v_draft_id), pg_typeof(v_team_id), pg_typeof(v_captain_players.id), 
                   pg_typeof(1), pg_typeof(v_captain_players.team_number), pg_typeof(1);
      
      INSERT INTO draft_picks (
        draft_id,
        team_id,
        player_id,
        round_number,
        pick_number,
        position_bucket,
        picked_at,
        picked_by
      ) VALUES (
        v_draft_id,
        v_team_id,
        v_captain_players.id,
        1,
        v_captain_players.team_number,
        1,
        NOW(),
        NULL -- Captains are pre-assigned, not picked by a user
      );

      RAISE LOG '✅ Successfully inserted draft pick';
    END;
  END LOOP;

  RAISE LOG '✅ All captains assigned and draft picks created';

  -- Return success
  v_result := json_build_object(
    'success', true,
    'draft_id', v_draft_id,
    'message', 'Draft scheduled successfully with teams and captains assigned'
  );
  
  RAISE LOG '🎉 Draft scheduling completed successfully: draft_id=%', v_draft_id;
  RETURN v_result;
EXCEPTION WHEN OTHERS THEN
  RAISE LOG '💥 ERROR in schedule_draft: %', SQLERRM;
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant necessary permissions
GRANT EXECUTE ON FUNCTION public.schedule_draft TO authenticated;
