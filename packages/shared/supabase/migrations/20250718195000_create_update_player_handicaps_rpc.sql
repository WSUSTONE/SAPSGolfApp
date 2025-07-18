-- Function to update player handicaps with elevated permissions
-- This bypasses RLS policies to allow test data helpers to update handicap information

CREATE OR REPLACE FUNCTION update_player_match_handicaps(
    p_player_match_id UUID,
    p_player_handicap INTEGER,
    p_opponent_handicap INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Update the player_matches record with calculated handicaps
    UPDATE player_matches 
    SET 
        player_handicap = p_player_handicap,
        opponent_handicap = p_opponent_handicap,
        updated_at = NOW()
    WHERE id = p_player_match_id;
    
    -- Check if the update was successful
    IF FOUND THEN
        RETURN TRUE;
    ELSE
        RETURN FALSE;
    END IF;
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION update_player_match_handicaps(UUID, INTEGER, INTEGER) TO authenticated;

-- Function to batch update multiple player match handicaps
CREATE OR REPLACE FUNCTION batch_update_player_match_handicaps(
    p_updates JSONB
)
RETURNS TABLE(
    player_match_id UUID,
    success BOOLEAN,
    error_message TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    update_record RECORD;
BEGIN
    -- Process each update in the batch
    FOR update_record IN 
        SELECT 
            (value->>'player_match_id')::UUID as player_match_id,
            (value->>'player_handicap')::INTEGER as player_handicap,
            (value->>'opponent_handicap')::INTEGER as opponent_handicap
        FROM jsonb_array_elements(p_updates)
    LOOP
        BEGIN
            -- Update the player_matches record
            UPDATE player_matches 
            SET 
                player_handicap = update_record.player_handicap,
                opponent_handicap = update_record.opponent_handicap,
                updated_at = NOW()
            WHERE id = update_record.player_match_id;
            
            -- Return success result
            RETURN QUERY SELECT 
                update_record.player_match_id,
                TRUE as success,
                NULL::TEXT as error_message;
                
        EXCEPTION WHEN OTHERS THEN
            -- Return error result
            RETURN QUERY SELECT 
                update_record.player_match_id,
                FALSE as success,
                SQLERRM as error_message;
        END;
    END LOOP;
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION batch_update_player_match_handicaps(JSONB) TO authenticated;
