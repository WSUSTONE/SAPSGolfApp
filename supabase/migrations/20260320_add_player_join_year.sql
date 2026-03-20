-- Move player tenure storage from years_active to year_joined and
-- update admin update RPC support for inline editing.

ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS year_joined bigint;

ALTER TABLE public.players
  DROP CONSTRAINT IF EXISTS players_year_joined_valid;

ALTER TABLE public.players
  ADD CONSTRAINT players_year_joined_valid
  CHECK (
    year_joined IS NULL
    OR (
      year_joined >= 1900
      AND year_joined <= EXTRACT(YEAR FROM current_date)::int + 1
    )
  );

-- Backfill year_joined from years_active where possible.
UPDATE public.players
SET year_joined = EXTRACT(YEAR FROM current_date)::bigint - years_active
WHERE year_joined IS NULL
  AND years_active IS NOT NULL;

-- Keep legacy years_active for now to avoid breaking older RPCs/views.
-- App usage moves to year_joined immediately; years_active can be dropped
-- in a later cleanup migration after all dependencies are updated.

CREATE OR REPLACE FUNCTION public.admin_update_player(
  p_player_id uuid,
  p_name text DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_phone text DEFAULT NULL,
  p_index numeric DEFAULT NULL,
  p_date_of_birth date DEFAULT NULL,
  p_year_joined bigint DEFAULT NULL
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
    updated_at = now()
  WHERE p.id = p_player_id
  RETURNING p.*;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_player(uuid, text, text, text, numeric, date, bigint) TO authenticated;
