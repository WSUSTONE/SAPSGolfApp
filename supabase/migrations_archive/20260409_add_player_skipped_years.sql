-- Add support for tracking seasons/years a player skipped.
-- This allows tenure/"years in league" metrics to exclude inactive years.

ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS skipped_years integer[] NOT NULL DEFAULT '{}';

CREATE OR REPLACE FUNCTION public.validate_skipped_years(p_years integer[])
RETURNS boolean
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  y integer;
  max_year integer := EXTRACT(YEAR FROM current_date)::int + 1;
BEGIN
  IF p_years IS NULL THEN
    RETURN true;
  END IF;

  FOREACH y IN ARRAY p_years LOOP
    IF y < 1900 OR y > max_year THEN
      RETURN false;
    END IF;
  END LOOP;

  RETURN true;
END;
$$;

ALTER TABLE public.players
  DROP CONSTRAINT IF EXISTS players_skipped_years_valid;

ALTER TABLE public.players
  ADD CONSTRAINT players_skipped_years_valid
  CHECK (public.validate_skipped_years(skipped_years));

DROP FUNCTION IF EXISTS public.admin_update_player(uuid, text, text, text, numeric, date, bigint);

CREATE OR REPLACE FUNCTION public.admin_update_player(
  p_player_id uuid,
  p_name text DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_phone text DEFAULT NULL,
  p_index numeric DEFAULT NULL,
  p_date_of_birth date DEFAULT NULL,
  p_year_joined bigint DEFAULT NULL,
  p_skipped_years integer[] DEFAULT NULL
)
RETURNS SETOF public.players
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean := false;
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

  RETURN QUERY
  UPDATE public.players p
  SET
    name = COALESCE(p_name, p.name),
    email = COALESCE(p_email, p.email),
    phone = COALESCE(p_phone, p.phone),
    index = COALESCE(p_index, p.index),
    date_of_birth = COALESCE(p_date_of_birth, p.date_of_birth),
    year_joined = COALESCE(p_year_joined, p.year_joined),
    skipped_years = COALESCE(p_skipped_years, p.skipped_years),
    updated_at = now()
  WHERE p.id = p_player_id
  RETURNING p.*;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_player(uuid, text, text, text, numeric, date, bigint, integer[]) TO authenticated;
