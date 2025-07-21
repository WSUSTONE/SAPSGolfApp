-- Migration to add functions for managing player scores in the new schema
-- This runs after the player_rounds table is created

-- Function to set a single hole score for a player
CREATE OR REPLACE FUNCTION public.set_player_score(
    p_match_id UUID,
    p_player_id UUID,
    p_opponent_id UUID,
    p_course_id UUID,
    p_tee_id UUID,
    p_hole_number INTEGER,
    p_score INTEGER,
    p_round_type TEXT DEFAULT 'nine_hole',
    p_nine_played TEXT DEFAULT 'front',
    p_tournament_id UUID DEFAULT NULL,
    p_round_number INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_round_id UUID;
    v_hole_column TEXT;
    v_update_sql TEXT;
    v_result JSONB;
BEGIN
    -- Validate hole number based on round type
    IF p_round_type = 'nine_hole' AND (p_hole_number < 1 OR p_hole_number > 9) THEN
        RETURN jsonb_build_object('success', false, 'message', 'Invalid hole number for 9-hole round');
    ELSIF p_round_type IN ('eighteen_hole', 'tournament_round') AND (p_hole_number < 1 OR p_hole_number > 18) THEN
        RETURN jsonb_build_object('success', false, 'message', 'Invalid hole number for 18-hole round');
    END IF;

    -- Determine the column to update based on hole number
    v_hole_column := 'hole' || p_hole_number || '_score';

    -- Check if a round record already exists
    SELECT id INTO v_round_id
    FROM public.player_rounds
    WHERE match_id = p_match_id 
      AND player_id = p_player_id
      AND ((p_round_type = 'nine_hole' AND nine_played = p_nine_played) OR 
           (p_round_type IN ('eighteen_hole', 'tournament_round') AND p_round_type = round_type))
      AND (p_tournament_id IS NULL OR tournament_id = p_tournament_id)
      AND (p_round_number IS NULL OR round_number = p_round_number)
    LIMIT 1;

    IF v_round_id IS NULL THEN
        -- Create a new round record if one doesn't exist
        INSERT INTO public.player_rounds (
            match_id, 
            player_id, 
            opponent_id, 
            course_id, 
            tee_id, 
            round_type, 
            nine_played,
            tournament_id,
            round_number,
            status
        )
        VALUES (
            p_match_id, 
            p_player_id, 
            p_opponent_id, 
            p_course_id, 
            p_tee_id, 
            p_round_type, 
            CASE WHEN p_round_type = 'nine_hole' THEN p_nine_played ELSE NULL END,
            p_tournament_id,
            p_round_number,
            'in_progress'
        )
        RETURNING id INTO v_round_id;
    END IF;

    -- Update the specific hole score using dynamic SQL to handle the column name
    EXECUTE format('UPDATE public.player_rounds SET %I = $1, status = ''in_progress'', updated_at = NOW() WHERE id = $2', v_hole_column)
    USING p_score, v_round_id;

    -- Get the updated record
    SELECT to_jsonb(pr.*) INTO v_result
    FROM public.player_rounds pr
    WHERE pr.id = v_round_id;

    -- Mark as completed if all holes are scored
    IF p_round_type = 'nine_hole' THEN
        UPDATE public.player_rounds
        SET status = 'completed',
            completed_at = CASE 
                WHEN hole1_score IS NOT NULL AND hole2_score IS NOT NULL AND 
                     hole3_score IS NOT NULL AND hole4_score IS NOT NULL AND 
                     hole5_score IS NOT NULL AND hole6_score IS NOT NULL AND 
                     hole7_score IS NOT NULL AND hole8_score IS NOT NULL AND 
                     hole9_score IS NOT NULL 
                THEN NOW() 
                ELSE completed_at 
            END
        WHERE id = v_round_id;
    ELSIF p_round_type IN ('eighteen_hole', 'tournament_round') THEN
        UPDATE public.player_rounds
        SET status = 'completed',
            completed_at = CASE 
                WHEN hole1_score IS NOT NULL AND hole2_score IS NOT NULL AND 
                     hole3_score IS NOT NULL AND hole4_score IS NOT NULL AND 
                     hole5_score IS NOT NULL AND hole6_score IS NOT NULL AND 
                     hole7_score IS NOT NULL AND hole8_score IS NOT NULL AND 
                     hole9_score IS NOT NULL AND hole10_score IS NOT NULL AND 
                     hole11_score IS NOT NULL AND hole12_score IS NOT NULL AND 
                     hole13_score IS NOT NULL AND hole14_score IS NOT NULL AND 
                     hole15_score IS NOT NULL AND hole16_score IS NOT NULL AND 
                     hole17_score IS NOT NULL AND hole18_score IS NOT NULL 
                THEN NOW() 
                ELSE completed_at 
            END
        WHERE id = v_round_id;
    END IF;

    RETURN jsonb_build_object('success', true, 'data', v_result);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'message', SQLERRM);
END;
$$;

-- Function to get a player's round data
CREATE OR REPLACE FUNCTION public.get_player_round(
    p_match_id UUID,
    p_player_id UUID,
    p_round_type TEXT DEFAULT 'nine_hole',
    p_nine_played TEXT DEFAULT 'front',
    p_tournament_id UUID DEFAULT NULL,
    p_round_number INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_result JSONB;
BEGIN
    SELECT to_jsonb(pr.*) INTO v_result
    FROM public.player_rounds pr
    WHERE pr.match_id = p_match_id
      AND pr.player_id = p_player_id
      AND pr.round_type = p_round_type
      AND (p_round_type != 'nine_hole' OR pr.nine_played = p_nine_played)
      AND (p_tournament_id IS NULL OR pr.tournament_id = p_tournament_id)
      AND (p_round_number IS NULL OR pr.round_number = p_round_number)
    LIMIT 1;

    RETURN jsonb_build_object('success', true, 'data', v_result);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'message', SQLERRM);
END;
$$;

-- Function to get all scores for a match
CREATE OR REPLACE FUNCTION public.get_match_scores(
    p_match_id UUID,
    p_round_type TEXT DEFAULT 'nine_hole',
    p_tournament_id UUID DEFAULT NULL,
    p_round_number INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_results JSONB;
BEGIN
    SELECT jsonb_agg(to_jsonb(pr)) INTO v_results
    FROM public.player_rounds pr
    WHERE pr.match_id = p_match_id
      AND pr.round_type = p_round_type
      AND (p_tournament_id IS NULL OR pr.tournament_id = p_tournament_id)
      AND (p_round_number IS NULL OR pr.round_number = p_round_number);

    RETURN jsonb_build_object('success', true, 'data', COALESCE(v_results, '[]'::jsonb));
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'message', SQLERRM);
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.set_player_score TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_round TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_match_scores TO authenticated;

-- Add comments for documentation
COMMENT ON FUNCTION public.set_player_score IS 'Sets a single hole score for a player, creating the round record if it does not exist.';
COMMENT ON FUNCTION public.get_player_round IS 'Retrieves the round data for a specific player in a match.';
COMMENT ON FUNCTION public.get_match_scores IS 'Retrieves all player rounds for a specific match.';
