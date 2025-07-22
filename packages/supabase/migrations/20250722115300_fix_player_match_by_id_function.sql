-- Drop the existing function
DROP FUNCTION IF EXISTS get_player_match_by_id(uuid);

-- Recreate the function to look for player_matches_extended.id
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
  player_handicap numeric,
  opponent_handicap numeric,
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
  FROM 
    player_matches_extended pme
  WHERE 
    pme.id = p_player_match_id;  -- Use id, not player_match_id
  
  -- If no rows were returned, return a single row with found=false
  IF NOT FOUND THEN
    RETURN QUERY SELECT 
      false AS found,
      NULL::uuid AS id,        -- Changed from player_match_id to id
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
