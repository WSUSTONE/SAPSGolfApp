-- Fix ambiguous column references in set_player_side_games.
-- Root cause: RETURNS TABLE(...) creates implicit PL/pgSQL OUT variables
-- with the same names as the table columns (player_id, season_id, etc.),
-- causing error 42702 even when the table is aliased in the body.
-- Fix: use RETURNS SETOF player_side_games — no shadow variables created.

CREATE OR REPLACE FUNCTION set_player_side_games(
  p_player_id   uuid,
  p_season_id   uuid,
  p_in_pot_game boolean DEFAULT NULL,
  p_in_kp_game  boolean DEFAULT NULL,
  p_has_paid    boolean DEFAULT NULL,
  p_amount_paid numeric  DEFAULT NULL
)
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

  INSERT INTO player_side_games AS psg (
    player_id,   season_id,   in_pot_game,                    in_kp_game,
    has_paid,                 amount_paid
  ) VALUES (
    p_player_id, v_season_id, COALESCE(p_in_pot_game, FALSE), COALESCE(p_in_kp_game, FALSE),
    COALESCE(p_has_paid, FALSE), COALESCE(p_amount_paid, 0)
  )
  ON CONFLICT (player_id, season_id) DO UPDATE
    SET
      in_pot_game = COALESCE(p_in_pot_game, psg.in_pot_game),
      in_kp_game  = COALESCE(p_in_kp_game,  psg.in_kp_game),
      has_paid    = COALESCE(p_has_paid,     psg.has_paid),
      amount_paid = COALESCE(p_amount_paid,  psg.amount_paid),
      updated_at  = now();

  RETURN QUERY
    SELECT psg.*
    FROM player_side_games psg
    WHERE psg.player_id = p_player_id
      AND psg.season_id = v_season_id;
END;
$$;

GRANT EXECUTE ON FUNCTION set_player_side_games(uuid, uuid, boolean, boolean, boolean, numeric) TO authenticated;
