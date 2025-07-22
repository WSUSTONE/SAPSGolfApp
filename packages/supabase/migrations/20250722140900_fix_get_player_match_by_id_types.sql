-- Fix get_player_match_by_id RPC function to use correct integer types for handicap columns
-- This resolves the type mismatch error: "Returned type integer does not match expected type numeric"

-- Drop the existing function
DROP FUNCTION IF EXISTS get_player_match_by_id(uuid);

-- Recreate the function with correct integer types for handicap columns
CREATE OR REPLACE FUNCTION get_player_match_by_id(p_player_match_id uuid)
RETURNS TABLE (
  found boolean,
  id uuid,
  match_id uuid,
  player_id uuid,
  opponent_id uuid,
  team_id uuid,
  opponent_team_id uuid,
  course_id uuid,
  tee_id uuid,
  date date,
  status text,
  player_name text,
  opponent_name text,
  team_name text,
  opponent_team_name text,
  course_name text,
  tee_time text,
  player_handicap integer,  -- Changed from numeric to integer
  opponent_handicap integer,  -- Changed from numeric to integer
  nine_played text,
  gross_score integer,
  net_score integer,
  points numeric,
  opponent_gross_score integer,
  opponent_net_score integer,
  opponent_points numeric
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    true AS found,
    pme.id,
    pme.match_id,
    pme.player_id,
    pme.opponent_id,
    pme.team_id,
    pme.opponent_team_id,
    pme.course_id,
    pme.tee_id,
    pme.date,
    pme.status,
    pme.player_name,
    pme.opponent_name,
    pme.team_name,
    pme.opponent_team_name,
    pme.course_name,
    pme.tee_time,
    pme.player_handicap,
    pme.opponent_handicap,
    pme.nine_played,
    pme.gross_score,
    pme.net_score,
    pme.points,
    pme.opponent_gross_score,
    pme.opponent_net_score,
    pme.opponent_points
  FROM player_matches_extended pme
  WHERE pme.id = p_player_match_id;

  -- If no record found, return a row with found = false
  IF NOT FOUND THEN
    RETURN QUERY
    SELECT 
      false AS found,
      NULL::uuid AS id,
      NULL::uuid AS match_id,
      NULL::uuid AS player_id,
      NULL::uuid AS opponent_id,
      NULL::uuid AS team_id,
      NULL::uuid AS opponent_team_id,
      NULL::uuid AS course_id,
      NULL::uuid AS tee_id,
      NULL::date AS date,
      NULL::text AS status,
      NULL::text AS player_name,
      NULL::text AS opponent_name,
      NULL::text AS team_name,
      NULL::text AS opponent_team_name,
      NULL::text AS course_name,
      NULL::text AS tee_time,
      NULL::integer AS player_handicap,  -- Changed from numeric to integer
      NULL::integer AS opponent_handicap,  -- Changed from numeric to integer
      NULL::text AS nine_played,
      NULL::integer AS gross_score,
      NULL::integer AS net_score,
      NULL::numeric AS points,
      NULL::integer AS opponent_gross_score,
      NULL::integer AS opponent_net_score,
      NULL::numeric AS opponent_points;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION get_player_match_by_id(uuid) TO authenticated;
