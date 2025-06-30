-- First, drop the existing function if it exists to allow for signature changes.
DROP FUNCTION IF EXISTS get_player_by_id(UUID);

-- Function to get a player's details by their ID, including their team and admin status.
-- This function joins players, team_players, and admins tables.
CREATE OR REPLACE FUNCTION get_player_by_id(p_player_id UUID)
RETURNS TABLE (
  id UUID,
  name TEXT,
  email TEXT,
  phone TEXT,
  index NUMERIC,
  date_of_birth DATE,
  years_active INTEGER,
  is_active BOOLEAN,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  team_id UUID,
  is_admin BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    p.id,
    p.name,
    p.email,
    p.phone,
    p.index,
    p.date_of_birth,
    p.years_active,
    p.is_active,
    p.created_at,
    p.updated_at,
    tp.team_id,
    (EXISTS (SELECT 1 FROM admins a WHERE a.player_id = p.id)) AS is_admin
  FROM
    players p
  LEFT JOIN
    team_players tp ON p.id = tp.player_id
  WHERE
    p.id = p_player_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
