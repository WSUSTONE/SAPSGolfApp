-- Tournament Signups Migration
-- Adds self-service tournament registration system modeled after season_signups

-- 1. Create tournament_signups table
CREATE TABLE IF NOT EXISTS public.tournament_signups (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
    tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
    signed_up_at timestamptz DEFAULT now() NOT NULL,
    paid_in_full boolean DEFAULT false NOT NULL,
    amount_paid numeric(8,2) DEFAULT 0 NOT NULL,
    payment_method text, -- 'cash', 'check', 'venmo', 'paypal', 'stripe', etc.
    notes text, -- admin notes
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    UNIQUE(player_id, tournament_id)
);

-- 2. Indexes
CREATE INDEX IF NOT EXISTS idx_tournament_signups_tournament_id 
    ON public.tournament_signups(tournament_id);
CREATE INDEX IF NOT EXISTS idx_tournament_signups_player_id 
    ON public.tournament_signups(player_id);

-- 3. Enable RLS
ALTER TABLE public.tournament_signups ENABLE ROW LEVEL SECURITY;

-- 4. RLS Policies

-- SELECT: Public can view signups (for roster display)
CREATE POLICY "tournament_signups_select_public"
    ON public.tournament_signups
    FOR SELECT
    TO anon, authenticated
    USING (true);

-- INSERT: Authenticated users can only sign themselves up
CREATE POLICY "tournament_signups_insert_own"
    ON public.tournament_signups
    FOR INSERT
    TO authenticated
    WITH CHECK (
        player_id IN (
            SELECT player_id FROM public.player_auth_mappings 
            WHERE auth_user_id = auth.uid()
        )
    );

-- UPDATE/DELETE: Only service_role (admin RPCs)
CREATE POLICY "tournament_signups_update_admin"
    ON public.tournament_signups
    FOR UPDATE
    TO service_role
    USING (true)
    WITH CHECK (true);

CREATE POLICY "tournament_signups_delete_admin"
    ON public.tournament_signups
    FOR DELETE
    TO service_role
    USING (true);

-- 5. Auto-update updated_at trigger
CREATE OR REPLACE FUNCTION public.update_tournament_signups_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_tournament_signups_updated_at ON public.tournament_signups;
CREATE TRIGGER trg_tournament_signups_updated_at
    BEFORE UPDATE ON public.tournament_signups
    FOR EACH ROW
    EXECUTE FUNCTION public.update_tournament_signups_updated_at();

-- 6. RPC: Sign up for tournament (idempotent)
CREATE OR REPLACE FUNCTION public.sign_up_for_tournament(p_tournament_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_player_id uuid;
    v_signup_id uuid;
    v_max_participants integer;
    v_current_count integer;
    v_registration_deadline date;
    v_is_registration_open boolean;
    v_result jsonb;
BEGIN
    -- Get player_id from auth mapping
    SELECT player_id INTO v_player_id
    FROM public.player_auth_mappings
    WHERE auth_user_id = auth.uid();
    
    IF v_player_id IS NULL THEN
        RAISE EXCEPTION 'Player not linked to authenticated user';
    END IF;
    
    -- Check tournament registration settings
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
    
    -- Check if already signed up
    SELECT id INTO v_signup_id
    FROM public.tournament_signups
    WHERE player_id = v_player_id AND tournament_id = p_tournament_id;
    
    IF v_signup_id IS NOT NULL THEN
        -- Return existing signup
        RETURN jsonb_build_object(
            'id', v_signup_id,
            'player_id', v_player_id,
            'tournament_id', p_tournament_id,
            'signed_up_at', (SELECT signed_up_at FROM public.tournament_signups WHERE id = v_signup_id),
            'already_signed_up', true
        );
    END IF;
    
    -- Check capacity
    IF v_max_participants IS NOT NULL THEN
        SELECT COUNT(*) INTO v_current_count
        FROM public.tournament_signups
        WHERE tournament_id = p_tournament_id;
        
        IF v_current_count >= v_max_participants THEN
            RAISE EXCEPTION 'Tournament is at capacity (%)', v_max_participants;
        END IF;
    END IF;
    
    -- Create signup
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

-- Grant execute to authenticated
GRANT EXECUTE ON FUNCTION public.sign_up_for_tournament(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sign_up_for_tournament(uuid) TO anon;

-- 7. RPC: Get all signups for a tournament (public)
CREATE OR REPLACE FUNCTION public.get_tournament_signups(p_tournament_id uuid)
RETURNS TABLE (
    signup_id uuid,
    player_id uuid,
    player_name text,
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
        ts.signed_up_at,
        ts.paid_in_full,
        ts.amount_paid
    FROM public.tournament_signups ts
    JOIN public.players p ON p.id = ts.player_id
    WHERE ts.tournament_id = p_tournament_id
    ORDER BY ts.signed_up_at ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_tournament_signups(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tournament_signups(uuid) TO anon;

-- 8. RPC: Get current player's signup for a tournament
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
    -- Get player_id from auth mapping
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
    WHERE ts.player_id = v_player_id AND ts.tournament_id = p_tournament_id;
    
    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_signup(uuid) TO authenticated;

-- 9. RPC: Admin update payment status
CREATE OR REPLACE FUNCTION public.admin_update_tournament_signup_payment(
    p_signup_id uuid,
    p_amount_paid numeric,
    p_paid_in_full boolean,
    p_payment_method text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.tournament_signups
    SET 
        amount_paid = p_amount_paid,
        paid_in_full = p_paid_in_full,
        payment_method = COALESCE(p_payment_method, payment_method),
        updated_at = now()
    WHERE id = p_signup_id;
    
    RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_tournament_signup_payment(uuid, numeric, boolean, text) TO service_role;

-- 10. RPC: Admin remove signup
CREATE OR REPLACE FUNCTION public.admin_remove_tournament_signup(p_signup_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    DELETE FROM public.tournament_signups WHERE id = p_signup_id;
    RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_remove_tournament_signup(uuid) TO service_role;

-- 11. RPC: Check tournament registration status (capacity, deadline, etc.)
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
    WHERE tournament_id = p_tournament_id;
    
    IF v_max_participants IS NOT NULL THEN
        v_spots_remaining := GREATEST(0, v_max_participants - v_current_count);
    ELSE
        v_spots_remaining := NULL; -- Unlimited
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
