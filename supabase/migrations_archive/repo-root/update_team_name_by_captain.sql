-- Create a function to update team name by captain (position 1 player)
-- This bypasses RLS by running as SECURITY DEFINER
--
-- IMPORTANT: The profanity word list here is duplicated in packages/core/src/utils/profanityFilter.ts.
-- Keep both lists in sync when adding or removing words.

CREATE OR REPLACE FUNCTION update_team_name_by_captain(
    p_team_id uuid,
    p_player_id uuid,
    p_new_name text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_player_position integer;
    v_normalized_name text;
BEGIN
    -- Verify player is on the team and get their position
    SELECT position INTO v_player_position
    FROM team_players
    WHERE team_id = p_team_id AND player_id = p_player_id;

    IF v_player_position IS NULL THEN
        RETURN json_build_object(
            'success', false,
            'error', 'Player is not a member of this team'
        );
    END IF;

    -- Verify player is in position 1 (captain)
    IF v_player_position != 1 THEN
        RETURN json_build_object(
            'success', false,
            'error', 'Only the player in position 1 can change the team name'
        );
    END IF;

    -- Validate name length
    IF length(trim(p_new_name)) = 0 THEN
        RETURN json_build_object('success', false, 'error', 'Team name cannot be empty');
    END IF;
    IF length(trim(p_new_name)) > 50 THEN
        RETURN json_build_object('success', false, 'error', 'Team name must be 50 characters or fewer');
    END IF;

    -- Check for profanity using simplified check
    v_normalized_name := lower(regexp_replace(p_new_name, '[^a-zA-Z0-9]', '', 'g'));
    
    IF v_normalized_name LIKE '%fuck%' 
       OR v_normalized_name LIKE '%shit%'
       OR v_normalized_name LIKE '%ass%'
       OR v_normalized_name LIKE '%bitch%'
       OR v_normalized_name LIKE '%damn%'
       OR v_normalized_name LIKE '%hell%'
       OR v_normalized_name LIKE '%crap%'
       OR v_normalized_name LIKE '%piss%'
       OR v_normalized_name LIKE '%dick%'
       OR v_normalized_name LIKE '%cock%'
       OR v_normalized_name LIKE '%pussy%'
       OR v_normalized_name LIKE '%tits%'
       OR v_normalized_name LIKE '%bastard%'
       OR v_normalized_name LIKE '%whore%'
       OR v_normalized_name LIKE '%slut%'
       OR v_normalized_name LIKE '%cunt%'
       OR v_normalized_name LIKE '%nigga%'
       OR v_normalized_name LIKE '%nigger%'
       OR v_normalized_name LIKE '%retard%'
       OR v_normalized_name LIKE '%fag%'
       OR v_normalized_name LIKE '%faggot%'
       OR v_normalized_name LIKE '%dyke%'
       OR v_normalized_name LIKE '%kike%'
       OR v_normalized_name LIKE '%spic%'
       OR v_normalized_name LIKE '%chink%'
       OR v_normalized_name LIKE '%gook%'
       OR v_normalized_name LIKE '%wetback%'
       OR v_normalized_name LIKE '%tranny%'
       OR v_normalized_name LIKE '%shemale%'
       OR v_normalized_name LIKE '%motherfucker%'
       OR v_normalized_name LIKE '%asshole%'
       OR v_normalized_name LIKE '%dumbass%'
       OR v_normalized_name LIKE '%jackass%'
       OR v_normalized_name LIKE '%bullshit%'
       OR v_normalized_name LIKE '%clusterfuck%'
       OR v_normalized_name LIKE '%fubar%'
       OR v_normalized_name LIKE '%wanker%'
       OR v_normalized_name LIKE '%twat%'
       OR v_normalized_name LIKE '%bollocks%'
       OR v_normalized_name LIKE '%bugger%'
       OR v_normalized_name LIKE '%arsed%'
       OR v_normalized_name LIKE '%knob%'
       OR v_normalized_name LIKE '%tosser%'
       OR v_normalized_name LIKE '%git%'
       OR v_normalized_name LIKE '%wank%'
       OR v_normalized_name LIKE '%shag%'
       OR v_normalized_name LIKE '%bollock%'
       OR v_normalized_name LIKE '%arse%'
       OR v_normalized_name LIKE '%prick%'
       OR v_normalized_name LIKE '%minger%'
       OR v_normalized_name LIKE '%slag%'
       OR v_normalized_name LIKE '%tart%'
       OR v_normalized_name LIKE '%sex%'
       OR v_normalized_name LIKE '%penis%'
       OR v_normalized_name LIKE '%vagina%'
       OR v_normalized_name LIKE '%boobs%'
       OR v_normalized_name LIKE '%anal%'
       OR v_normalized_name LIKE '%oral%'
       OR v_normalized_name LIKE '%blowjob%'
       OR v_normalized_name LIKE '%handjob%'
       OR v_normalized_name LIKE '%rimjob%'
       OR v_normalized_name LIKE '%creampie%'
       OR v_normalized_name LIKE '%bukkake%'
       OR v_normalized_name LIKE '%facial%'
       OR v_normalized_name LIKE '%cum%'
       OR v_normalized_name LIKE '%jizz%'
       OR v_normalized_name LIKE '%sperm%'
       OR v_normalized_name LIKE '%erect%'
       OR v_normalized_name LIKE '%horny%'
       OR v_normalized_name LIKE '%rape%'
       OR v_normalized_name LIKE '%molest%'
       OR v_normalized_name LIKE '%kill%'
       OR v_normalized_name LIKE '%murder%'
       OR v_normalized_name LIKE '%death%'
       OR v_normalized_name LIKE '%die%'
       OR v_normalized_name LIKE '%suicide%'
       OR v_normalized_name LIKE '%shoot%'
       OR v_normalized_name LIKE '%stab%'
       OR v_normalized_name LIKE '%bomb%'
       OR v_normalized_name LIKE '%terrorist%'
       OR v_normalized_name LIKE '%hitler%'
       OR v_normalized_name LIKE '%nazi%'
       OR v_normalized_name LIKE '%kkk%'
       OR v_normalized_name LIKE '%klan%' THEN
        RETURN json_build_object(
            'success', false,
            'error', 'Team name contains inappropriate language'
        );
    END IF;

    -- Update the team name
    UPDATE teams
    SET name = trim(p_new_name),
        updated_at = now()
    WHERE id = p_team_id;

    IF NOT FOUND THEN
        RETURN json_build_object(
            'success', false,
            'error', 'Team not found'
        );
    END IF;

    RETURN json_build_object(
        'success', true,
        'team_id', p_team_id,
        'name', trim(p_new_name)
    );
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION update_team_name_by_captain(uuid, uuid, text) TO authenticated;
