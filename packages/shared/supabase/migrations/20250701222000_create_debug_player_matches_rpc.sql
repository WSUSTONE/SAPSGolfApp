-- This migration adds a temporary RPC function for debugging purposes.
-- It directly queries the player_matches table to verify if a player has match entries.

CREATE OR REPLACE FUNCTION public.debug_get_player_matches_by_id(p_player_id uuid)
RETURNS SETOF public.player_matches
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT *
    FROM public.player_matches
    WHERE player_id = p_player_id;
END;
$$;
