-- Tournament Signup Withdrawal
-- Adds soft-delete withdrawal for player self-service cancellation.
-- Withdrawn rows are preserved for audit trail; re-signup clears the flag.

-- 1. Add withdrawn_at column
ALTER TABLE public.tournament_signups
    ADD COLUMN IF NOT EXISTS withdrawn_at timestamptz;

-- 2. Update get_tournament_signups to exclude withdrawn signups
CREATE OR REPLACE FUNCTION public.get_tournament_signups(p_tournament_id uuid)
RETURNS TABLE (
    signup_id uuid,
    player_id uuid,
    player_name text,
    player_index numeric,
    signed_up_at timestamptz,
    paid_in_full boolean,
    amount_paid numeric
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT
        ts.id AS signup_id,
        ts.player_id,
        p.name AS player_name,
        p.index AS player_index,
        ts.signed_up_at,
        ts.paid_in_full,
        ts.amount_paid
    FROM public.tournament_signups ts
    JOIN public.players p ON p.id = ts.player_id
    WHERE ts.tournament_id = p_tournament_id
      AND ts.withdrawn_at IS NULL
    ORDER BY ts.signed_up_at ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_tournament_signups(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tournament_signups(uuid) TO anon;

-- 3. Update get_player_tournament_signup to exclude withdrawn signups
CREATE OR REPLACE FUNCTION public.get_player_tournament_signup(p_tournament_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
    v_player_id uuid;
    v_result jsonb;
BEGIN
    SELECT player_id INTO v_player_id
    FROM public.player_auth_mappings
    WHERE auth_user_id = auth.uid();

    IF v_player_id IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT jsonb_build_object(
        'id', ts.id,
        'player_id', ts.player_id,
        'tournament_id', ts.tournament_id,
        'signed_up_at', ts.signed_up_at,
        'paid_in_full', ts.paid_in_full,
        'amount_paid', ts.amount_paid,
        'payment_method', ts.payment_method,
        'notes', ts.notes
    ) INTO v_result
    FROM public.tournament_signups ts
    WHERE ts.player_id = v_player_id
      AND ts.tournament_id = p_tournament_id
      AND ts.withdrawn_at IS NULL;

    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_signup(uuid) TO authenticated;

-- 4. Update sign_up_for_tournament to support re-signup after withdrawal
CREATE OR REPLACE FUNCTION public.sign_up_for_tournament(p_tournament_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_player_id uuid;
    v_signup_id uuid;
    v_withdrawn_at timestamptz;
    v_max_participants integer;
    v_current_count integer;
    v_registration_deadline date;
    v_is_registration_open boolean;
BEGIN
    SELECT player_id INTO v_player_id
    FROM public.player_auth_mappings
    WHERE auth_user_id = auth.uid();

    IF v_player_id IS NULL THEN
        RAISE EXCEPTION 'Player not linked to authenticated user';
    END IF;

    SELECT
        is_registration_open,
        max_participants,
        registration_deadline
    INTO
        v_is_registration_open,
        v_max_participants,
        v_registration_deadline
    FROM public.tournaments
    WHERE id = p_tournament_id;

    IF v_is_registration_open IS NULL THEN
        RAISE EXCEPTION 'Tournament not found';
    END IF;

    IF NOT v_is_registration_open THEN
        RAISE EXCEPTION 'Registration is not open for this tournament';
    END IF;

    IF v_registration_deadline IS NOT NULL AND v_registration_deadline < CURRENT_DATE THEN
        RAISE EXCEPTION 'Registration deadline has passed';
    END IF;

    -- Check for any existing row (including withdrawn)
    SELECT id, withdrawn_at INTO v_signup_id, v_withdrawn_at
    FROM public.tournament_signups
    WHERE player_id = v_player_id AND tournament_id = p_tournament_id;

    IF v_signup_id IS NOT NULL THEN
        IF v_withdrawn_at IS NULL THEN
            -- Active signup already exists
            RETURN jsonb_build_object(
                'id', v_signup_id,
                'player_id', v_player_id,
                'tournament_id', p_tournament_id,
                'signed_up_at', (SELECT signed_up_at FROM public.tournament_signups WHERE id = v_signup_id),
                'already_signed_up', true
            );
        ELSE
            -- Re-signup after withdrawal: check capacity first
            IF v_max_participants IS NOT NULL THEN
                SELECT COUNT(*) INTO v_current_count
                FROM public.tournament_signups
                WHERE tournament_id = p_tournament_id AND withdrawn_at IS NULL;

                IF v_current_count >= v_max_participants THEN
                    RAISE EXCEPTION 'Tournament is at capacity (%)', v_max_participants;
                END IF;
            END IF;

            UPDATE public.tournament_signups
            SET withdrawn_at = NULL,
                signed_up_at = now(),
                updated_at = now()
            WHERE id = v_signup_id;

            RETURN jsonb_build_object(
                'id', v_signup_id,
                'player_id', v_player_id,
                'tournament_id', p_tournament_id,
                'signed_up_at', now(),
                'already_signed_up', false
            );
        END IF;
    END IF;

    -- New signup: check capacity
    IF v_max_participants IS NOT NULL THEN
        SELECT COUNT(*) INTO v_current_count
        FROM public.tournament_signups
        WHERE tournament_id = p_tournament_id AND withdrawn_at IS NULL;

        IF v_current_count >= v_max_participants THEN
            RAISE EXCEPTION 'Tournament is at capacity (%)', v_max_participants;
        END IF;
    END IF;

    INSERT INTO public.tournament_signups (player_id, tournament_id)
    VALUES (v_player_id, p_tournament_id)
    RETURNING id INTO v_signup_id;

    RETURN jsonb_build_object(
        'id', v_signup_id,
        'player_id', v_player_id,
        'tournament_id', p_tournament_id,
        'signed_up_at', now(),
        'already_signed_up', false
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.sign_up_for_tournament(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sign_up_for_tournament(uuid) TO anon;

-- 5. Update get_tournament_registration_status to exclude withdrawn signups from count
CREATE OR REPLACE FUNCTION public.get_tournament_registration_status(p_tournament_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
    v_max_participants integer;
    v_current_count integer;
    v_registration_deadline date;
    v_is_registration_open boolean;
    v_entry_fee integer;
    v_spots_remaining integer;
BEGIN
    SELECT
        is_registration_open,
        max_participants,
        registration_deadline,
        entry_fee
    INTO
        v_is_registration_open,
        v_max_participants,
        v_registration_deadline,
        v_entry_fee
    FROM public.tournaments
    WHERE id = p_tournament_id;

    IF v_is_registration_open IS NULL THEN
        RETURN jsonb_build_object('error', 'Tournament not found');
    END IF;

    SELECT COUNT(*) INTO v_current_count
    FROM public.tournament_signups
    WHERE tournament_id = p_tournament_id AND withdrawn_at IS NULL;

    IF v_max_participants IS NOT NULL THEN
        v_spots_remaining := GREATEST(0, v_max_participants - v_current_count);
    ELSE
        v_spots_remaining := NULL;
    END IF;

    RETURN jsonb_build_object(
        'is_registration_open', v_is_registration_open,
        'max_participants', v_max_participants,
        'current_signups', v_current_count,
        'spots_remaining', v_spots_remaining,
        'registration_deadline', v_registration_deadline,
        'is_deadline_passed', COALESCE(v_registration_deadline < CURRENT_DATE, false),
        'entry_fee', v_entry_fee,
        'days_until_deadline', CASE
            WHEN v_registration_deadline IS NULL THEN NULL
            ELSE (v_registration_deadline - CURRENT_DATE)
        END
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_tournament_registration_status(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tournament_registration_status(uuid) TO anon;

-- 6. New RPC: player self-service withdrawal
CREATE OR REPLACE FUNCTION public.withdraw_from_tournament(p_tournament_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_player_id uuid;
    v_signup_id uuid;
BEGIN
    SELECT player_id INTO v_player_id
    FROM public.player_auth_mappings
    WHERE auth_user_id = auth.uid();

    IF v_player_id IS NULL THEN
        RAISE EXCEPTION 'Player not linked to authenticated user';
    END IF;

    SELECT id INTO v_signup_id
    FROM public.tournament_signups
    WHERE player_id = v_player_id
      AND tournament_id = p_tournament_id
      AND withdrawn_at IS NULL;

    IF v_signup_id IS NULL THEN
        RAISE EXCEPTION 'No active signup found for this tournament';
    END IF;

    UPDATE public.tournament_signups
    SET withdrawn_at = now(),
        updated_at = now()
    WHERE id = v_signup_id;

    RETURN jsonb_build_object(
        'success', true,
        'signup_id', v_signup_id,
        'withdrawn_at', now()
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.withdraw_from_tournament(uuid) TO authenticated;
