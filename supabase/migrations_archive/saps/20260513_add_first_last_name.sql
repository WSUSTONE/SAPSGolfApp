-- =============================================================================
-- Add first_name / last_name columns to players
--
-- Strategy:
--   1. Add nullable columns (no existing data disrupted)
--   2. Backfill: split existing name on first space
--   3. Update admin_update_player RPC to accept + persist the new fields
--   4. Keep name column alive — it remains the display fallback
-- =============================================================================

-- 1. Add columns
ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS first_name text,
  ADD COLUMN IF NOT EXISTS last_name  text;

-- 2. Backfill from existing name field
UPDATE public.players
SET
  first_name = split_part(trim(name), ' ', 1),
  last_name  = NULLIF(trim(substring(trim(name) FROM position(' ' IN trim(name)) + 1)), '')
WHERE first_name IS NULL;

-- 3. Recreate admin_update_player with first_name / last_name params
--    Drop old signature first to avoid overload ambiguity
DROP FUNCTION IF EXISTS public.admin_update_player(uuid, text, text, text, numeric, date, bigint, integer[]);

CREATE OR REPLACE FUNCTION public.admin_update_player(
  p_player_id   uuid,
  p_name        text    DEFAULT NULL,
  p_email       text    DEFAULT NULL,
  p_phone       text    DEFAULT NULL,
  p_index       numeric DEFAULT NULL,
  p_date_of_birth date  DEFAULT NULL,
  p_year_joined bigint  DEFAULT NULL,
  p_skipped_years integer[] DEFAULT NULL,
  p_first_name  text    DEFAULT NULL,
  p_last_name   text    DEFAULT NULL
)
RETURNS SETOF public.players
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean := false;
  v_effective_name text;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.admins a
    JOIN public.player_auth_mappings pam ON pam.player_id = a.player_id
    WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF auth.role() <> 'service_role' AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Only admins can update player records';
  END IF;

  -- Derive name from first+last if both provided but name not explicitly set
  IF p_name IS NULL AND p_first_name IS NOT NULL AND p_last_name IS NOT NULL THEN
    v_effective_name := trim(p_first_name || ' ' || p_last_name);
  ELSIF p_name IS NULL AND p_first_name IS NOT NULL THEN
    v_effective_name := trim(p_first_name);
  ELSE
    v_effective_name := p_name;
  END IF;

  RETURN QUERY
  UPDATE public.players p
  SET
    name         = COALESCE(v_effective_name, p.name),
    first_name   = COALESCE(p_first_name, p.first_name),
    last_name    = COALESCE(p_last_name, p.last_name),
    email        = COALESCE(p_email, p.email),
    phone        = COALESCE(p_phone, p.phone),
    index        = COALESCE(p_index, p.index),
    date_of_birth = COALESCE(p_date_of_birth, p.date_of_birth),
    year_joined  = COALESCE(p_year_joined, p.year_joined),
    skipped_years = COALESCE(p_skipped_years, p.skipped_years),
    updated_at   = now()
  WHERE p.id = p_player_id
  RETURNING p.*;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_player(uuid, text, text, text, numeric, date, bigint, integer[], text, text) TO authenticated;
