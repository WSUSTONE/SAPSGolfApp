-- Create RPC for admin to update tournament with registration fields
-- SECURITY DEFINER bypasses RLS for admin operations

CREATE OR REPLACE FUNCTION public.admin_update_tournament(
    p_tournament_id uuid,
    p_name text,
    p_season_id uuid,
    p_start_date date,
    p_end_date date,
    p_status text,
    p_scoring_type text,
    p_format_category text,
    p_format_subtype text,
    p_is_registration_open boolean DEFAULT false,
    p_registration_deadline date DEFAULT NULL,
    p_max_participants integer DEFAULT NULL,
    p_entry_fee numeric DEFAULT NULL,
    p_description text DEFAULT NULL,
    p_team_size integer DEFAULT NULL,
    p_course_id uuid DEFAULT NULL,
    p_is_hidden boolean DEFAULT false,
    p_exclude_from_index boolean DEFAULT false
)
RETURNS public.tournaments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_admin boolean;
    v_result public.tournaments;
BEGIN
    -- Check if user is admin
    SELECT EXISTS (
        SELECT 1
        FROM public.player_auth_mappings pam
        JOIN public.admins a ON a.player_id = pam.player_id
        WHERE pam.auth_user_id = auth.uid()
    ) INTO v_is_admin;

    IF NOT v_is_admin THEN
        RAISE EXCEPTION 'Only admins can update tournaments';
    END IF;

    -- Update tournament (cast only actual enum types)
    UPDATE public.tournaments SET
        name = p_name,
        season_id = p_season_id,
        start_date = p_start_date,
        end_date = p_end_date,
        status = p_status,
        scoring_type = p_scoring_type,
        format_category = p_format_category::tournament_format_category,
        format_subtype = p_format_subtype::tournament_format_subtype,
        is_registration_open = p_is_registration_open,
        registration_deadline = p_registration_deadline,
        max_participants = p_max_participants,
        entry_fee = p_entry_fee,
        description = p_description,
        team_size = p_team_size,
        course_id = p_course_id,
        is_hidden = p_is_hidden,
        exclude_from_index = p_exclude_from_index,
        updated_at = now()
    WHERE id = p_tournament_id
    RETURNING * INTO v_result;

    IF v_result.id IS NULL THEN
        RAISE EXCEPTION 'Tournament not found: %', p_tournament_id;
    END IF;

    RETURN v_result;
END;
$$;

-- Grant execute to authenticated users (admin check is inside the function)
GRANT EXECUTE ON FUNCTION public.admin_update_tournament(
    uuid, text, uuid, date, date, text, text, text, text, boolean, date, integer, numeric, text, integer, uuid, boolean, boolean
) TO authenticated;
