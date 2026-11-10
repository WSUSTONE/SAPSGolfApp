-- Adds RPC that verifies whether a player profile already exists for a given email
-- Used during self-service signup to short-circuit when the email is unknown.

CREATE OR REPLACE FUNCTION public.check_player_email_exists(
  p_email text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_exists boolean;
BEGIN
  SELECT EXISTS(
    SELECT 1
    FROM public.players
    WHERE lower(email) = lower(p_email)
  ) INTO v_exists;

  RETURN v_exists;
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_player_email_exists(text)
  TO anon, authenticated, service_role;
