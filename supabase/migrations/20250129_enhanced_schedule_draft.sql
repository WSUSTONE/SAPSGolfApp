-- Enhanced schedule_draft with teams and captains
-- Building incrementally from working baseline

DROP FUNCTION IF EXISTS public.schedule_draft(UUID, INTEGER, TIMESTAMPTZ);

CREATE OR REPLACE FUNCTION public.schedule_draft(
  p_season_id UUID,
  p_team_count INTEGER,
  p_draft_date TIMESTAMPTZ
)
RETURNS JSON AS $$
DECLARE
  v_draft_id UUID;
  v_team_counter INTEGER := 1;
  v_captain_cursor RECORD;
  v_current_captain_index INTEGER := 1;
BEGIN
  RAISE LOG '🚀 Enhanced schedule_draft called: season_id=%, team_count=%, draft_date=%', p_season_id, p_team_count, p_draft_date;
  
  -- Create draft record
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

  -- Create teams with default names (with leading zeros for teams 1-9)
  FOR v_team_counter IN 1..p_team_count LOOP
    INSERT INTO teams (
      season_id,
      name,
      created_at
    ) VALUES (
      p_season_id,
      CASE 
        WHEN v_team_counter < 10 THEN 'Team 0' || v_team_counter
        ELSE 'Team ' || v_team_counter
      END,
      NOW()
    );
  END LOOP;

  RAISE LOG '✅ All % teams created', p_team_count;

  -- Verify teams were created before assigning captains
  DECLARE
    v_team_count_check INTEGER;
  BEGIN
    SELECT COUNT(*) INTO v_team_count_check
    FROM teams
    WHERE season_id = p_season_id;
    
    IF v_team_count_check != p_team_count THEN
      RAISE LOG '❌ Team creation failed: expected % teams, got %', p_team_count, v_team_count_check;
      RETURN json_build_object('success', false, 'error', 'Team creation failed');
    END IF;
    
    RAISE LOG '✅ Team creation verified: % teams exist', v_team_count_check;
  END;

  -- Assign captains to teams (Position 1) - Get lowest handicap players
  -- Get the lowest handicap players from all active players (not just first X)
  FOR v_captain_cursor IN 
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
  LOOP
    RAISE LOG '👤 Assigning captain % (index: %) to team %', v_captain_cursor.name, v_captain_cursor."index", v_current_captain_index;
    
    -- Get the team ID for this captain using row_number
    DECLARE
      v_team_id UUID;
    BEGIN
      SELECT id INTO v_team_id
      FROM (
        SELECT id, ROW_NUMBER() OVER (ORDER BY created_at) as rn
        FROM teams
        WHERE season_id = p_season_id
      ) t
      WHERE rn = v_current_captain_index;
      
      -- Check if team_id is valid
      IF v_team_id IS NULL THEN
        RAISE LOG '❌ No team found for captain assignment %', v_current_captain_index;
        CONTINUE;
      END IF;
      
      RAISE LOG '🏢 Assigning captain % (hcp: %) to team % (id: %)', v_captain_cursor.name, v_captain_cursor."index", v_current_captain_index, v_team_id;
      
      -- Check if captain already assigned to this team
      DECLARE
        v_existing_count INTEGER;
      BEGIN
        SELECT COUNT(*) INTO v_existing_count
        FROM team_players
        WHERE team_id = v_team_id AND position = 1;
        
        IF v_existing_count > 0 THEN
          RAISE LOG '⚠️ Team % already has a captain, skipping', v_current_captain_index;
          v_current_captain_index := v_current_captain_index + 1;
          CONTINUE;
        END IF;
        
        -- Assign captain to team (Position 1)
        INSERT INTO team_players (
          team_id,
          player_id,
          position,
          created_at
        ) VALUES (
          v_team_id,
          v_captain_cursor.id,
          1,
          NOW()
        );

        -- Create draft pick record for captain assignment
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
          v_captain_cursor.id,
          1,
          v_current_captain_index,
          1,
          NOW(),
          NULL -- Captains are pre-assigned, not picked by a user
        );
        
        RAISE LOG '✅ Captain % assigned to team % with draft pick created', v_captain_cursor.name, v_current_captain_index;
        
        v_current_captain_index := v_current_captain_index + 1;
      END;
    END;
  END LOOP;

  RAISE LOG '✅ All captains assigned successfully';

  -- Create draft picks for all remaining active players (the player pool)
  DECLARE
    v_draft_pool_cursor RECORD;
    v_pick_counter INTEGER := p_team_count + 1; -- Start after captains
    v_round_counter INTEGER := 1;
    v_position_counter INTEGER := 1;
  BEGIN
    RAISE LOG '🏊 Setting up draft pool for remaining players';
    
    -- Get all active players except those already assigned as captains
    FOR v_draft_pool_cursor IN 
      SELECT id, name, "index"
      FROM players
      WHERE is_active = true
      AND id NOT IN (
        SELECT player_id 
        FROM team_players tp
        JOIN teams t ON tp.team_id = t.id
        WHERE t.season_id = p_season_id
      )
      ORDER BY 
        CASE 
          WHEN "index" IS NOT NULL THEN 0 
          ELSE 1 
        END,
        "index" ASC,
        name ASC
    LOOP
      -- Assign to teams in snake draft order
      DECLARE
        v_draft_team_id UUID;
        v_current_round INTEGER;
        v_current_pick INTEGER;
        v_current_position INTEGER;
      BEGIN
        -- Calculate round and pick number for snake draft
        v_current_round := ((v_pick_counter - 1) / p_team_count) + 1;
        v_current_pick := ((v_pick_counter - 1) % p_team_count) + 1;
        
        -- Calculate position bucket (cycle through positions 1-6)
        v_current_position := ((v_pick_counter - 1) % 6) + 1;
        
        -- Determine team based on snake draft order
        IF v_current_round % 2 = 1 THEN
          -- Odd round: forward order (Team 01, Team 02, ...)
          SELECT id INTO v_draft_team_id
          FROM (
            SELECT id, ROW_NUMBER() OVER (ORDER BY created_at) as rn
            FROM teams
            WHERE season_id = p_season_id
          ) t
          WHERE rn = v_current_pick;
        ELSE
          -- Even round: reverse order (Team 12, Team 11, ...)
          SELECT id INTO v_draft_team_id
          FROM (
            SELECT id, ROW_NUMBER() OVER (ORDER BY created_at DESC) as rn
            FROM teams
            WHERE season_id = p_season_id
          ) t
          WHERE rn = v_current_pick;
        END IF;
        
        -- Create draft pick record for pool player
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
          v_draft_team_id,
          v_draft_pool_cursor.id,
          v_current_round,
          v_current_pick,
          v_current_position,
          NULL, -- Not picked yet, just in pool
          NULL -- Not picked by anyone yet
        );
        
        RAISE LOG '🎯 Pool player % assigned to round % pick % position %', 
          v_draft_pool_cursor.name, v_current_round, v_current_pick, v_current_position;
        
        v_pick_counter := v_pick_counter + 1;
      END;
    END LOOP;
    
    RAISE LOG '✅ Draft pool set up with % total picks', v_pick_counter - 1;
  END;

  -- Return success
  RETURN json_build_object(
    'success', true,
    'draft_id', v_draft_id,
    'message', 'Draft scheduled with teams, captains, and full player pool'
  );
EXCEPTION WHEN OTHERS THEN
  RAISE LOG '💥 ERROR in enhanced schedule_draft: %', SQLERRM;
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.schedule_draft TO authenticated;
