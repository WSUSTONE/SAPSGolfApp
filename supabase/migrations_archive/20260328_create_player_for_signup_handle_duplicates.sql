-- =============================================================================
-- Update create_player_for_signup to:
--   1. Use p_year_joined (replaces old p_years_active parameter)
--   2. Detect duplicate email before INSERT and return already_exists flag
--      instead of surfacing a raw unique constraint error to the client
-- =============================================================================

-- Drop old function versions to prevent ambiguity
DROP FUNCTION IF EXISTS public.create_player_for_signup(
  p_name text, p_email text, p_phone text, p_index numeric, 
  p_date_of_birth text, p_year_joined integer
);
DROP FUNCTION IF EXISTS public.create_player_for_signup(
  p_name text, p_email text, p_phone text, p_index numeric, 
  p_date_of_birth text, p_year_joined bigint
);

CREATE OR REPLACE FUNCTION public.create_player_for_signup(
  p_name        text,
  p_email       text,
  p_phone       text     DEFAULT NULL,
  p_index       numeric  DEFAULT 0,
  p_date_of_birth text   DEFAULT NULL,
  p_year_joined bigint   DEFAULT NULL,
  -- Legacy alias kept so older clients still work
  p_years_active integer DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_id    uuid;
  v_email_norm   text;
  v_already_exists boolean := false;
BEGIN
  -- Normalise the email the same way we store it
  v_email_norm := lower(trim(p_email));

  IF v_email_norm IS NULL OR v_email_norm = '' THEN
    RAISE EXCEPTION 'Email is required';
  END IF;

  -- Check whether a player with this email already exists.
  -- Do this BEFORE the INSERT to give a meaningful response rather than
  -- surfacing a raw unique-constraint error.
  SELECT id INTO v_player_id
    FROM public.players
   WHERE lower(trim(email)) = v_email_norm
   LIMIT 1;

  IF v_player_id IS NOT NULL THEN
    -- Player already exists – tell the caller so it can offer the claim flow.
    RETURN json_build_object(
      'id',             v_player_id,
      'already_exists', true
    );
  END IF;

  -- Insert the new player
  INSERT INTO public.players (
    name,
    email,
    phone,
    index,
    date_of_birth,
    year_joined,
    years_active,
    is_active,
    created_at,
    updated_at
  )
  VALUES (
    p_name,
    v_email_norm,
    p_phone,
    p_index,
    CASE WHEN p_date_of_birth IS NOT NULL AND p_date_of_birth <> ''
         THEN p_date_of_birth::date
         ELSE NULL
    END,
    p_year_joined,
    -- Back-fill years_active from year_joined when supplied for legacy columns
    CASE WHEN p_year_joined IS NOT NULL
         THEN (EXTRACT(YEAR FROM now())::int - p_year_joined::int)
         ELSE p_years_active
    END,
    false,   -- inactive until admin approval
    now(),
    now()
  )
  RETURNING id INTO v_player_id;

  RETURN json_build_object(
    'id',             v_player_id,
    'already_exists', false
  );

EXCEPTION
  WHEN unique_violation THEN
    -- Race condition: someone inserted the same email between our SELECT and INSERT.
    -- Return the existing player so the caller can offer the claim flow.
    SELECT id INTO v_player_id
      FROM public.players
     WHERE lower(trim(email)) = v_email_norm
     LIMIT 1;

    RETURN json_build_object(
      'id',             v_player_id,
      'already_exists', true
    );
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Failed to create player: %', SQLERRM;
END;
$$;

-- Grant to both authenticated and anon so the signup flow works before the
-- user session is fully established.
GRANT EXECUTE ON FUNCTION public.create_player_for_signup(text, text, text, numeric, text, bigint, integer)
  TO authenticated, anon;
