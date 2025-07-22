-- Drop the existing function
DROP FUNCTION IF EXISTS get_player_match_by_id(uuid);

-- Recreate the function with correct return types
CREATE OR REPLACE FUNCTION get_player_match_by_id(p_player_match_id uuid)
RETURNS TABLE (
  found boolean,
  player_match_id uuid,
  match_id uuid,
  player_id uuid,
  opponent_id uuid,
  team_id uuid,
  opponent_team_id uuid,
  course_id uuid,
  tee_id uuid,
  match_date timestamp with time zone,
  status text,
  player_name text,
  opponent_name text,
  team_name text,
  opponent_team_name text,
  course_name text,
  tee_name text,
  tee_color text,
  player_handicap numeric(4,1),  -- Changed from integer to numeric(4,1)
  opponent_handicap numeric(4,1), -- Changed from integer to numeric(4,1)
  nine_played text,
  gross_score integer,
  net_score integer,
  points numeric(4,1),          -- Changed from integer to numeric(4,1)
  opponent_gross_score integer,
  opponent_net_score integer,
  opponent_points numeric(4,1)  -- Changed from integer to numeric(4,1)
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    true AS found,
    pme.*
  FROM 
    player_matches_extended pme
  WHERE 
    pme.player_match_id = p_player_match_id;
  
  -- If no rows were returned, return a single row with found=false
  IF NOT FOUND THEN
    RETURN QUERY SELECT 
      false AS found,
      NULL::uuid AS player_match_id,
      NULL::uuid AS match_id,
      NULL::uuid AS player_id,
      NULL::uuid AS opponent_id,
      NULL::uuid AS team_id,
      NULL::uuid AS opponent_team_id,
      NULL::uuid AS course_id,
      NULL::uuid AS tee_id,
      NULL::timestamp with time zone AS match_date,
      NULL::text AS status,
      NULL::text AS player_name,
      NULL::text AS opponent_name,
      NULL::text AS team_name,
      NULL::text AS opponent_team_name,
      NULL::text AS course_name,
      NULL::text AS tee_name,
      NULL::text AS tee_color,
      NULL::numeric(4,1) AS player_handicap,
      NULL::numeric(4,1) AS opponent_handicap,
      NULL::text AS nine_played,
      NULL::integer AS gross_score,
      NULL::integer AS net_score,
      NULL::numeric(4,1) AS points,
      NULL::integer AS opponent_gross_score,
      NULL::integer AS opponent_net_score,
      NULL::numeric(4,1) AS opponent_points;
  END IF;
END;
$$ LANGUAGE plpgsql;
