-- RPC: Get tournament signups with player details (for admin team formation)
-- Returns signups with payment status for admin to select who plays

CREATE OR REPLACE FUNCTION public.admin_get_tournament_signups_for_teams(
    p_tournament_id uuid
)
RETURNS TABLE (
    signup_id uuid,
    player_id uuid,
    player_name text,
    player_handicap numeric,
    signed_up_at timestamptz,
    paid_in_full boolean,
    amount_paid numeric,
    payment_method text,
    notes text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_admin boolean;
BEGIN
    -- Check if user is admin
    SELECT EXISTS (
        SELECT 1
        FROM public.player_auth_mappings pam
        JOIN public.admins a ON a.player_id = pam.player_id
        WHERE pam.auth_user_id = auth.uid()
    ) INTO v_is_admin;

    IF NOT v_is_admin THEN
        RAISE EXCEPTION 'Only admins can view tournament signups for team formation';
    END IF;

    RETURN QUERY
    SELECT 
        ts.id as signup_id,
        ts.player_id,
        COALESCE(p.display_name, p.first_name || ' ' || p.last_name) as player_name,
        p.handicap_index as player_handicap,
        ts.signed_up_at,
        ts.paid_in_full,
        ts.amount_paid,
        ts.payment_method,
        ts.notes
    FROM public.tournament_signups ts
    JOIN public.players p ON p.id = ts.player_id
    WHERE ts.tournament_id = p_tournament_id
    ORDER BY ts.signed_up_at ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_tournament_signups_for_teams(uuid) TO authenticated;


-- RPC: Import selected signups into tournament_players
-- Allows admin to pick which paid/signup players actually play

CREATE OR REPLACE FUNCTION public.admin_import_signups_to_tournament(
    p_tournament_id uuid,
    p_signup_ids uuid[]
)
RETURNS TABLE (
    imported_count integer,
    tournament_player_ids uuid[]
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_admin boolean;
    v_imported_count integer := 0;
    v_tournament_player_ids uuid[] := ARRAY[]::uuid[];
    v_signup record;
    v_tournament_player_id uuid;
BEGIN
    -- Check if user is admin
    SELECT EXISTS (
        SELECT 1
        FROM public.player_auth_mappings pam
        JOIN public.admins a ON a.player_id = pam.player_id
        WHERE pam.auth_user_id = auth.uid()
    ) INTO v_is_admin;

    IF NOT v_is_admin THEN
        RAISE EXCEPTION 'Only admins can import signups to tournament';
    END IF;

    -- Process each signup
    FOR v_signup IN
        SELECT ts.*, p.display_name, p.first_name, p.last_name, p.handicap_index
        FROM public.tournament_signups ts
        JOIN public.players p ON p.id = ts.player_id
        WHERE ts.id = ANY(p_signup_ids)
        AND ts.tournament_id = p_tournament_id
    LOOP
        -- Check if player already in tournament
        SELECT id INTO v_tournament_player_id
        FROM public.tournament_players
        WHERE tournament_id = p_tournament_id
        AND player_id = v_signup.player_id;

        IF v_tournament_player_id IS NULL THEN
            -- Insert new tournament player
            INSERT INTO public.tournament_players (
                tournament_id,
                player_id,
                is_active,
                created_at,
                updated_at
            ) VALUES (
                p_tournament_id,
                v_signup.player_id,
                true,
                now(),
                now()
            )
            RETURNING id INTO v_tournament_player_id;

            v_imported_count := v_imported_count + 1;
            v_tournament_player_ids := array_append(v_tournament_player_ids, v_tournament_player_id);
        ELSE
            -- Player already exists, just add to return array
            v_tournament_player_ids := array_append(v_tournament_player_ids, v_tournament_player_id);
        END IF;
    END LOOP;

    RETURN QUERY SELECT v_imported_count, v_tournament_player_ids;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_import_signups_to_tournament(uuid, uuid[]) TO authenticated;
