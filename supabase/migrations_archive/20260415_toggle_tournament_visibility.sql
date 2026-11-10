-- Create RPC function to toggle tournament visibility (is_hidden)
-- This allows admin users to quickly hide/show tournaments from the management page

CREATE OR REPLACE FUNCTION public.toggle_tournament_visibility(
  p_tournament_id UUID,
  p_is_hidden BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_is_admin BOOLEAN;
BEGIN
  -- Check if current user is admin
  SELECT is_admin INTO v_is_admin
  FROM public.is_admin(auth.uid());
  
  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Only admin users can toggle tournament visibility';
  END IF;
  
  -- Update the tournament
  UPDATE public.tournaments
  SET is_hidden = p_is_hidden
  WHERE id = p_tournament_id;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tournament not found';
  END IF;
END;
$$;

-- Grant execute to authenticated users (RPC will check admin status internally)
GRANT EXECUTE ON FUNCTION public.toggle_tournament_visibility TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_tournament_visibility TO service_role;
