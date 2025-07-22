-- First, let's check the current column structure of player_matches_extended
-- The view might be using 'id' instead of 'player_match_id' for the first column

-- Drop the view with CASCADE to handle dependencies
DROP VIEW IF EXISTS player_matches_extended CASCADE;

-- Recreate the view with explicitly named columns, including player_match_id
CREATE VIEW player_matches_extended AS
SELECT
    pm.id AS player_match_id,  -- Explicitly name this as player_match_id
    m.id AS match_id,
    pm.player_id,
    pm.opponent_id,
    pm.team_id,
    pm.opponent_team_id,
    m.course_id,
    pm.tee_id,
    m.match_date,
    pm.status,  -- Using player_matches status as discussed
    p1.name AS player_name,
    p2.name AS opponent_name,
    t1.name AS team_name,
    t2.name AS opponent_team_name,
    c.name AS course_name,
    t.name AS tee_name,
    t.color AS tee_color,
    pm.player_handicap,
    pm.opponent_handicap,
    pm.nine_played,
    pm.gross_score,
    pm.net_score,
    pm.points,
    pm.opponent_gross_score,
    pm.opponent_net_score,
    pm.opponent_points
FROM
    player_matches pm
JOIN
    matches m ON pm.match_id = m.id
JOIN
    players p1 ON pm.player_id = p1.id
JOIN
    players p2 ON pm.opponent_id = p2.id
JOIN
    teams t1 ON pm.team_id = t1.id
JOIN
    teams t2 ON pm.opponent_team_id = t2.id
LEFT JOIN
    courses c ON m.course_id = c.id
LEFT JOIN
    tees t ON pm.tee_id = t.id;

-- Recreate the get_player_matches_by_status function
CREATE OR REPLACE FUNCTION get_player_matches_by_status(p_player_id uuid, p_statuses text[] DEFAULT '{}'::text[])
RETURNS SETOF player_matches_extended AS $$
BEGIN
  IF array_length(p_statuses, 1) > 0 THEN
    RETURN QUERY
    SELECT *
    FROM player_matches_extended
    WHERE player_id = p_player_id
    AND status = ANY(p_statuses);
  ELSE
    RETURN QUERY
    SELECT *
    FROM player_matches_extended
    WHERE player_id = p_player_id;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Recreate the get_team_matches_by_status function
CREATE OR REPLACE FUNCTION get_team_matches_by_status(p_team_id uuid, p_statuses text[] DEFAULT '{}'::text[])
RETURNS SETOF player_matches_extended AS $$
BEGIN
  IF array_length(p_statuses, 1) > 0 THEN
    RETURN QUERY
    SELECT *
    FROM player_matches_extended pme
    WHERE pme.team_id = p_team_id
    AND pme.status = ANY(p_statuses);
  ELSE
    RETURN QUERY
    SELECT *
    FROM player_matches_extended pme
    WHERE pme.team_id = p_team_id;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Now fix the get_player_match_by_id function to match
DROP FUNCTION IF EXISTS get_player_match_by_id(uuid);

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
  player_handicap numeric(4,1),
  opponent_handicap numeric(4,1),
  nine_played text,
  gross_score integer,
  net_score integer,
  points numeric(4,1),
  opponent_gross_score integer,
  opponent_net_score integer,
  opponent_points numeric(4,1)
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    true AS found,
    *
  FROM 
    player_matches_extended
  WHERE 
    player_match_id = p_player_match_id;
  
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
