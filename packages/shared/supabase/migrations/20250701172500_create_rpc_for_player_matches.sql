-- Function to get upcoming matches for a specific player
CREATE OR REPLACE FUNCTION public.get_player_upcoming_matches(p_player_id uuid)
RETURNS SETOF public.player_upcoming_matches -- Use the existing view's type
AS $$
BEGIN
    RETURN QUERY
    SELECT *
    FROM public.player_upcoming_matches
    WHERE player_id = p_player_id;
END;
$$ LANGUAGE plpgsql;
