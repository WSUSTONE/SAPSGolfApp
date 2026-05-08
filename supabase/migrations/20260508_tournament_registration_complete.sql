-- Tournament Registration Feature - Complete Setup
-- Adds registration columns to tournaments table and fixes RLS for admin updates

-- 1. Add registration columns (if not already added)
ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS is_registration_open boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS registration_deadline date,
  ADD COLUMN IF NOT EXISTS max_participants integer,
  ADD COLUMN IF NOT EXISTS entry_fee numeric(8,2);

-- 2. Enable RLS (safe to run multiple times)
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;

-- 3. Drop any existing conflicting policies
DROP POLICY IF EXISTS "tournaments_update_admin" ON public.tournaments;
DROP POLICY IF EXISTS "tournaments_update_authenticated" ON public.tournaments;
DROP POLICY IF EXISTS "tournaments_select_authenticated" ON public.tournaments;

-- 4. Create admin-only update policy
-- Admins are identified via player_auth_mappings -> admins join
CREATE POLICY "tournaments_update_admin"
    ON public.tournaments
    FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.player_auth_mappings pam
            JOIN public.admins a ON a.player_id = pam.player_id
            WHERE pam.auth_user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.player_auth_mappings pam
            JOIN public.admins a ON a.player_id = pam.player_id
            WHERE pam.auth_user_id = auth.uid()
        )
    );

-- 5. Allow all authenticated users to read tournaments
CREATE POLICY "tournaments_select_authenticated"
    ON public.tournaments
    FOR SELECT
    TO authenticated
    USING (true);

-- 6. Add column comments for documentation
COMMENT ON COLUMN public.tournaments.is_registration_open IS 'Whether the tournament is open for player self-registration';
COMMENT ON COLUMN public.tournaments.registration_deadline IS 'Optional deadline after which signups are closed';
COMMENT ON COLUMN public.tournaments.max_participants IS 'Optional maximum number of participants allowed';
COMMENT ON COLUMN public.tournaments.entry_fee IS 'Optional entry fee amount in dollars';
