-- Create function to populate player matches for a given week
-- This function creates player match records for all matches in a given week
-- It handles tee time assignments, front/back nine rotation, and player matching

CREATE OR REPLACE FUNCTION public.populate_player_matches_for_week(
    p_week_number INTEGER
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_match RECORD;
    v_home_players RECORD;
    v_away_players RECORD;
    v_tee_time TIMESTAMP;
    v_tee_time_interval INTERVAL = '8 minutes'::INTERVAL;
    v_rotation_offset INTEGER;
    v_front_positions INTEGER[];
    v_back_positions INTEGER[];
    v_tee_id UUID;
    v_blue_tee_id UUID;
    v_white_tee_id UUID;
    v_tee_time_counter INTEGER := 0;
    v_tee_time_slot INTERVAL := '16 minutes'::INTERVAL;  -- Time between groups
    v_home_team_name TEXT;
    v_away_team_name TEXT;
    v_home_player_name TEXT;
    v_away_player_name TEXT;
    v_home_players_count INTEGER;
    v_away_players_count INTEGER;
BEGIN
    -- Calculate rotation offset (alternates front/back every 2 weeks)
    v_rotation_offset := ((p_week_number - 1) / 2) % 2;
    
    -- Set front/back positions based on rotation
    IF v_rotation_offset = 0 THEN
        v_front_positions := ARRAY[1,2,3];
        v_back_positions := ARRAY[4,5,6];
    ELSE
        v_front_positions := ARRAY[4,5,6];
        v_back_positions := ARRAY[1,2,3];
    END IF;
    
    -- Process each match for the week
    FOR v_match IN 
        SELECT m.*, c.id as course_id, 
               ht.name as home_team_name, 
               at.name as away_team_name
        FROM matches m
        JOIN courses c ON m.course_id = c.id
        JOIN teams ht ON m.home_team_id = ht.id
        JOIN teams at ON m.away_team_id = at.id
        WHERE m.week_number = p_week_number
        ORDER BY m.date
    LOOP
        -- First, delete any existing player matches for this match to avoid duplicates
        DELETE FROM player_matches WHERE match_id = v_match.id;
        
        -- Get tee IDs for this course
       SELECT id INTO v_blue_tee_id 
       FROM tees 
       WHERE course_id = v_match.course_id AND LOWER(color) = 'blue'
       LIMIT 1;

       SELECT id INTO v_white_tee_id 
       FROM tees 
       WHERE course_id = v_match.course_id AND LOWER(color) = 'white'
       LIMIT 1;
        
        -- Set initial tee time for this match (default to 10:00 AM)
        v_tee_time := (v_match.date || ' 10:00:00')::TIMESTAMP;
        v_tee_time := v_tee_time + (v_tee_time_slot * v_tee_time_counter);
        v_tee_time_counter := v_tee_time_counter + 1;
        
        -- Log match info
        RAISE NOTICE 'Processing match %: % vs % (ID: %)', 
            v_match.id, v_match.home_team_name, v_match.away_team_name, v_match.id;
            
        -- Get player counts for both teams
        SELECT COUNT(*) INTO v_home_players_count 
        FROM team_players 
        WHERE team_id = v_match.home_team_id;
        
        SELECT COUNT(*) INTO v_away_players_count 
        FROM team_players 
        WHERE team_id = v_match.away_team_id;
        
        RAISE NOTICE '  Team % has % players, Team % has % players', 
            v_match.home_team_name, v_home_players_count,
            v_match.away_team_name, v_away_players_count;
            
        -- Process home team players
        FOR v_home_players IN
            SELECT tp.player_id, tp.position, p.name
            FROM team_players tp
            JOIN players p ON tp.player_id = p.id
            WHERE tp.team_id = v_match.home_team_id
            ORDER BY tp.position
            LIMIT 6  -- Only take first 6 players
        LOOP
            -- Find opponent from away team with same position
            SELECT tp.player_id, p.name
            INTO v_away_players
            FROM team_players tp
            JOIN players p ON tp.player_id = p.id
            WHERE tp.team_id = v_match.away_team_id
            AND tp.position = v_home_players.position
            LIMIT 1;
            
            -- Log the match attempt
            IF v_away_players IS NOT NULL THEN
                RAISE NOTICE '  Match found: % (pos: %, ID: %) vs % (pos: %, ID: %)', 
                    v_home_players.name, 
                    v_home_players.position, v_home_players.player_id,
                    v_away_players.name,
                    v_home_players.position, v_away_players.player_id;
            ELSE
                RAISE NOTICE '  No opponent found for % (pos: %, ID: %) - position % not found in away team', 
                    v_home_players.name, 
                    v_home_players.position, v_home_players.player_id,
                    v_home_players.position;
            END IF;
            
            -- Only proceed if we found an opponent
            CONTINUE WHEN v_away_players IS NULL;
            
            -- Determine if this position plays front or back and set tee time
            DECLARE
                v_nine_played TEXT;
                v_player_tee_time TIMESTAMP;
                v_tee_id_used UUID;
            BEGIN
                -- Assign tee time and nine based on position
                IF v_home_players.position = ANY(v_front_positions) THEN
                    v_nine_played := 'front';
                    v_player_tee_time := v_tee_time;
                ELSE
                    v_nine_played := 'back';
                    v_player_tee_time := v_tee_time + (v_tee_time_interval * 3);  -- Back nine starts after front nine
                END IF;
                
                -- Set tee color based on position (1-3: Blue, 4-6: White)
                IF v_home_players.position <= 3 THEN
                    v_tee_id_used := v_blue_tee_id;
                ELSE
                    v_tee_id_used := v_white_tee_id;
                END IF;
                
                -- Insert player match (only one record per match-up)
                -- We'll use the lower player_id as the main player to ensure consistency
                DECLARE
                    v_player_match_id UUID;
                    v_hole_number INTEGER;
                BEGIN
                    IF v_home_players.player_id < v_away_players.player_id THEN
                        INSERT INTO player_matches (
                            match_id,
                            player_id,
                            opponent_id,
                            tee_time,
                            position,
                            nine_played,
                            tee_id,
                            created_at,
                            updated_at
                        ) VALUES (
                            v_match.id,
                            v_home_players.player_id,
                            v_away_players.player_id,
                            v_player_tee_time::TEXT,
                            v_home_players.position,
                            v_nine_played,
                            v_tee_id_used,
                            NOW(),
                            NOW()
                        ) RETURNING id INTO v_player_match_id;
                    ELSE
                        -- If away player has lower ID, insert with them as the main player
                        INSERT INTO player_matches (
                            match_id,
                            player_id,
                            opponent_id,
                            tee_time,
                            position,
                            nine_played,
                            tee_id,
                            created_at,
                            updated_at
                        ) VALUES (
                            v_match.id,
                            v_away_players.player_id,
                            v_home_players.player_id,
                            v_player_tee_time::TEXT,
                            v_home_players.position,
                            v_nine_played,
                            v_tee_id_used,
                            NOW(),
                            NOW()
                        ) RETURNING id INTO v_player_match_id;
                    END IF;

                    -- Create a single score record for this player match with all holes initialized to NULL
                    -- Use the player_match_id as the score record ID for 1:1 relationship
                    INSERT INTO scores (
                        id,
                        p_hole1, p_hole2, p_hole3, p_hole4, p_hole5, p_hole6, p_hole7, p_hole8, p_hole9,
                        o_hole1, o_hole2, o_hole3, o_hole4, o_hole5, o_hole6, o_hole7, o_hole8, o_hole9,
                        created_at,
                        updated_at
                    ) VALUES (
                        v_player_match_id,  -- This ensures the scores.id matches player_matches.id
                        NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,  -- Player holes (p_hole1-9)
                        NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,  -- Opponent holes (o_hole1-9)
                        NOW(),
                        NOW()
                    );
                    
                    -- Note: We're not updating player_matches.score_id as the column doesn't exist
                    -- The relationship is maintained by having scores.id = player_matches.id
                END;
            END;
        END LOOP;
    END LOOP;
    
    RAISE NOTICE 'Successfully populated player matches for week %', p_week_number;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error populating player matches for week %: %', p_week_number, SQLERRM;
END;
$$;
