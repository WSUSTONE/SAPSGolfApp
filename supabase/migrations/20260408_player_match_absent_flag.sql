-- Add absent flags to player_matches
-- When a player is marked absent their opponent is awarded 8 points.
-- The present player's scores are still saved for handicap purposes.
-- The absent player gets 0 points and no round data is recorded for their handicap.

ALTER TABLE player_matches
  ADD COLUMN IF NOT EXISTS player_absent  boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS opponent_absent boolean NOT NULL DEFAULT false;

-- -----------------------------------------------------------------------
-- update_player_match_totals
-- Writes final totals + points + absent flags onto a single player_matches
-- row (admin score-entry path that uses one row per pairing).
-- -----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_player_match_totals(
  p_player_match_id       uuid,
  p_gross_score           integer,
  p_net_score             integer,
  p_opponent_gross_score  integer,
  p_opponent_net_score    integer,
  p_points                numeric,
  p_opponent_points       numeric,
  p_player_absent         boolean DEFAULT false,
  p_opponent_absent       boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_match_id uuid;
BEGIN
  -- Update the player_matches row
  UPDATE player_matches
  SET
    gross_score           = p_gross_score,
    net_score             = p_net_score,
    opponent_gross_score  = p_opponent_gross_score,
    opponent_net_score    = p_opponent_net_score,
    points                = p_points,
    opponent_points       = p_opponent_points,
    player_absent         = p_player_absent,
    opponent_absent       = p_opponent_absent,
    status                = 'completed',
    updated_at            = now()
  WHERE id = p_player_match_id
  RETURNING match_id INTO v_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'player_match not found');
  END IF;

  -- Propagate status to the parent match if every sibling is completed
  UPDATE matches
  SET status = 'completed', updated_at = now()
  WHERE id = v_match_id
    AND NOT EXISTS (
      SELECT 1 FROM player_matches
      WHERE match_id = v_match_id
        AND (status IS NULL OR status <> 'completed')
    );

  RETURN jsonb_build_object('success', true);
END;
$$;
