-- Adds a helper RPC for validating whether an email exists in auth.users
-- This is used before sending password reset emails so we can surface
-- a friendlier error when the address is unknown.

CREATE OR REPLACE FUNCTION public.check_auth_email_exists(
  p_email text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = auth, public
AS $$
DECLARE
  v_exists boolean;
BEGIN
  SELECT EXISTS(
    SELECT 1
    FROM auth.users
    WHERE lower(email) = lower(p_email)
  ) INTO v_exists;

  RETURN v_exists;
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_auth_email_exists(text)
  TO anon, authenticated, service_role;
