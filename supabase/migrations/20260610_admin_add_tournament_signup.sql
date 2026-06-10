-- RPC: Admin manually add a player to a tournament signup
-- Allows admins to sign up a player on their behalf, bypassing registration open/deadline checks.
-- Clears any existing decline for the player on this tournament (mirrors sign_up_for_tournament behavior).

CREATE OR REPLACE FUNCTION public.admin_add_tournament_signup(
    p_tournament_id uuid,
    p_player_id     uuid,
    p_paid_in_full  boolean  DEFAULT false,
    p_amount_paid   numeric  DEFAULT 0,
    p_payment_method text    DEFAULT NULL,
    p_notes         text     DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_admin boolean;
    v_signup_id uuid;
BEGIN
    -- Verify caller is an admin
    SELECT EXISTS (
        SELECT 1
        FROM public.player_auth_mappings pam
        JOIN public.admins a ON a.player_id = pam.player_id
        WHERE pam.auth_user_id = auth.uid()
    ) INTO v_is_admin;

    IF NOT v_is_admin THEN
        RAISE EXCEPTION 'Only admins can manually add tournament signups';
    END IF;

    -- Verify player exists
    IF NOT EXISTS (SELECT 1 FROM public.players WHERE id = p_player_id) THEN
        RAISE EXCEPTION 'Player not found: %', p_player_id;
    END IF;

    -- Verify tournament exists
    IF NOT EXISTS (SELECT 1 FROM public.tournaments WHERE id = p_tournament_id) THEN
        RAISE EXCEPTION 'Tournament not found: %', p_tournament_id;
    END IF;

    -- Clear any existing decline for this player/tournament (keep states mutually exclusive)
    DELETE FROM public.tournament_declines
    WHERE tournament_id = p_tournament_id
      AND player_id = p_player_id;

    -- Upsert the signup (idempotent — if already signed up, update payment info)
    INSERT INTO public.tournament_signups (
        player_id,
        tournament_id,
        signed_up_at,
        paid_in_full,
        amount_paid,
        payment_method,
        notes
    ) VALUES (
        p_player_id,
        p_tournament_id,
        now(),
        p_paid_in_full,
        COALESCE(p_amount_paid, 0),
        p_payment_method,
        p_notes
    )
    ON CONFLICT (player_id, tournament_id)
    DO UPDATE SET
        paid_in_full   = EXCLUDED.paid_in_full,
        amount_paid    = EXCLUDED.amount_paid,
        payment_method = EXCLUDED.payment_method,
        notes          = EXCLUDED.notes,
        updated_at     = now()
    RETURNING id INTO v_signup_id;

    RETURN jsonb_build_object(
        'success', true,
        'signup_id', v_signup_id
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_add_tournament_signup(uuid, uuid, boolean, numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_add_tournament_signup(uuid, uuid, boolean, numeric, text, text) TO service_role;
