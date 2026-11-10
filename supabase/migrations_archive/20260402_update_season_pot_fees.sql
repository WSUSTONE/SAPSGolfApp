-- RPC to update pot game fee settings on a season.
-- Runs as SECURITY DEFINER so it bypasses RLS (same pattern as update_season).
-- Only board admins should call this; enforce that at the application level.

CREATE OR REPLACE FUNCTION update_season_pot_fees(
    p_season_id   uuid,
    p_pot_game_fee            numeric,
    p_kp_game_fee             numeric,
    p_pot_game_gross_exclude  integer
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE seasons
    SET
        pot_game_fee           = p_pot_game_fee,
        kp_game_fee            = p_kp_game_fee,
        pot_game_gross_exclude = p_pot_game_gross_exclude,
        updated_at             = now()
    WHERE id = p_season_id;

    IF NOT FOUND THEN
        RETURN json_build_object('success', false, 'error', 'Season not found');
    END IF;

    RETURN json_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION update_season_pot_fees(uuid, numeric, numeric, integer) TO authenticated;
