-- Function to create a player during self-service signup
-- Uses SECURITY DEFINER to bypass RLS policies
-- This is necessary because new users don't have permissions to insert into players table

CREATE OR REPLACE FUNCTION public.create_player_for_signup(
  p_name text,
  p_email text,
  p_phone text DEFAULT NULL,
  p_index numeric DEFAULT 0,
  p_date_of_birth text DEFAULT NULL,
  p_years_active integer DEFAULT 0
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player_id uuid;
  v_timestamp timestamptz;
BEGIN
  v_timestamp := now();
  
  -- Create the player record
  INSERT INTO public.players (
    name,
    email,
    phone,
    index,
    date_of_birth,
    years_active,
    is_active,
    created_at,
    updated_at
  )
  VALUES (
    p_name,
    lower(trim(p_email)),
    p_phone,
    p_index,
    CASE WHEN p_date_of_birth IS NOT NULL AND p_date_of_birth != '' 
         THEN p_date_of_birth::date 
         ELSE NULL 
    END,
    p_years_active,
    false, -- New players start inactive until admin approval
    v_timestamp,
    v_timestamp
  )
  RETURNING id INTO v_player_id;
  
  -- Return the player ID as JSON
  RETURN json_build_object('id', v_player_id);
  
EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Failed to create player: %', SQLERRM;
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.create_player_for_signup(text, text, text, numeric, text, integer) 
  TO authenticated, anon;

-- Add comment for documentation
COMMENT ON FUNCTION public.create_player_for_signup IS 
  'Creates a new player record during self-service signup. Uses SECURITY DEFINER to bypass RLS policies since new users do not have insert permissions on the players table.';
