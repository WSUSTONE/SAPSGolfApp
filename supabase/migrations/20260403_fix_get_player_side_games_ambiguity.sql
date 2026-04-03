-- Fix ambiguous column references in get_player_side_games.
-- Same root cause as set_player_side_games: RETURNS TABLE(...) declares
-- implicit PL/pgSQL OUT variables that shadow the table column names,
-- causing error 42702.  Fix: RETURNS SETOF player_side_games.

CREATE OR REPLACE FUNCTION get_player_side_games(p_season_id uuid DEFAULT NULL)
RETURNS SETOF player_side_games
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season_id uuid;
BEGIN
  IF p_season_id IS NULL THEN
    SELECT s.id INTO v_season_id FROM seasons s WHERE s.is_active = TRUE LIMIT 1;
  ELSE
    v_season_id := p_season_id;
  END IF;

  RETURN QUERY
    SELECT psg.*
    FROM player_side_games psg
    WHERE psg.season_id = v_season_id;
END;
$$;

GRANT EXECUTE ON FUNCTION get_player_side_games(uuid) TO authenticated;
