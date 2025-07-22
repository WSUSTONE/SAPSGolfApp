-- Create function to get match leader based on scores
CREATE OR REPLACE FUNCTION get_match_leader(p_match_id uuid)
RETURNS TABLE (
  found boolean,
  match_id uuid,
  player_one_id uuid,
  player_two_id uuid,
  player_one_name text,
  player_two_name text,
  player_one_points numeric,
  player_two_points numeric,
  leader_id uuid,
  leader_name text,
  points_difference numeric
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    true AS found,
    pm1.match_id,
    pm1.player_id AS player_one_id,
    pm1.opponent_id AS player_two_id,
    p1.name AS player_one_name,
    p2.name AS player_two_name,
    COALESCE(SUM(
      CASE 
        WHEN s.player_id = pm1.player_id THEN calc_point_value(s.hole_number, s.player_id, s.gross_score, s.opponent_gross_score, pm1.player_handicap, pm1.opponent_handicap)
        ELSE 0
      END
    ), 0) AS player_one_points,
    COALESCE(SUM(
      CASE 
        WHEN s.player_id = pm1.opponent_id THEN calc_point_value(s.hole_number, s.player_id, s.gross_score, s.opponent_gross_score, pm2.player_handicap, pm2.opponent_handicap)
        ELSE 0
      END
    ), 0) AS player_two_points,
    CASE
      WHEN COALESCE(SUM(
        CASE 
          WHEN s.player_id = pm1.player_id THEN calc_point_value(s.hole_number, s.player_id, s.gross_score, s.opponent_gross_score, pm1.player_handicap, pm1.opponent_handicap)
          ELSE 0
        END
      ), 0) > COALESCE(SUM(
        CASE 
          WHEN s.player_id = pm1.opponent_id THEN calc_point_value(s.hole_number, s.player_id, s.gross_score, s.opponent_gross_score, pm2.player_handicap, pm2.opponent_handicap)
          ELSE 0
        END
      ), 0) THEN pm1.player_id
      WHEN COALESCE(SUM(
        CASE 
          WHEN s.player_id = pm1.player_id THEN calc_point_value(s.hole_number, s.player_id, s.gross_score, s.opponent_gross_score, pm1.player_handicap, pm1.opponent_handicap)
          ELSE 0
        END
      ), 0) < COALESCE(SUM(
        CASE 
          WHEN s.player_id = pm1.opponent_id THEN calc_point_value(s.hole_number, s.player_id, s.gross_score, s.opponent_gross_score, pm2.player_handicap, pm2.opponent_handicap)
          ELSE 0
        END
      ), 0) THEN pm1.opponent_id
      ELSE NULL
    END AS leader_id,
    CASE
      WHEN COALESCE(SUM(
        CASE 
          WHEN s.player_id = pm1.player_id THEN calc_point_value(s.hole_number, s.player_id, s.gross_score, s.opponent_gross_score, pm1.player_handicap, pm1.opponent_handicap)
          ELSE 0
        END
      ), 0) > COALESCE(SUM(
        CASE 
          WHEN s.player_id = pm1.opponent_id THEN calc_point_value(s.hole_number, s.player_id, s.gross_score, s.opponent_gross_score, pm2.player_handicap, pm2.opponent_handicap)
          ELSE 0
        END
      ), 0) THEN p1.name
      WHEN COALESCE(SUM(
        CASE 
          WHEN s.player_id = pm1.player_id THEN calc_point_value(s.hole_number, s.player_id, s.gross_score, s.opponent_gross_score, pm1.player_handicap, pm1.opponent_handicap)
          ELSE 0
        END
      ), 0) < COALESCE(SUM(
        CASE 
          WHEN s.player_id = pm1.opponent_id THEN calc_point_value(s.hole_number, s.player_id, s.gross_score, s.opponent_gross_score, pm2.player_handicap, pm2.opponent_handicap)
          ELSE 0
        END
      ), 0) THEN p2.name
      ELSE 'Tied'
    END AS leader_name,
    ABS(COALESCE(SUM(
      CASE 
        WHEN s.player_id = pm1.player_id THEN calc_point_value(s.hole_number, s.player_id, s.gross_score, s.opponent_gross_score, pm1.player_handicap, pm1.opponent_handicap)
        ELSE 0
      END
    ), 0) - COALESCE(SUM(
      CASE 
        WHEN s.player_id = pm1.opponent_id THEN calc_point_value(s.hole_number, s.player_id, s.gross_score, s.opponent_gross_score, pm2.player_handicap, pm2.opponent_handicap)
        ELSE 0
      END
    ), 0)) AS points_difference
  FROM player_matches pm1
  JOIN player_matches pm2 ON pm2.match_id = pm1.match_id AND pm2.player_id = pm1.opponent_id
  JOIN players p1 ON p1.id = pm1.player_id
  JOIN players p2 ON p2.id = pm1.opponent_id
  LEFT JOIN scores s ON (s.player_id = pm1.player_id OR s.player_id = pm1.opponent_id) 
    AND s.match_id = pm1.match_id
  WHERE pm1.match_id = p_match_id
  GROUP BY pm1.match_id, pm1.player_id, pm1.opponent_id, p1.name, p2.name, pm1.player_handicap, pm1.opponent_handicap, pm2.player_handicap, pm2.opponent_handicap
  LIMIT 1;

  -- If no rows were returned, return a single row with found=false
  IF NOT FOUND THEN
    RETURN QUERY SELECT 
      false AS found,
      NULL::uuid AS match_id,
      NULL::uuid AS player_one_id,
      NULL::uuid AS player_two_id,
      NULL::text AS player_one_name,
      NULL::text AS player_two_name,
      NULL::numeric AS player_one_points,
      NULL::numeric AS player_two_points,
      NULL::uuid AS leader_id,
      NULL::text AS leader_name,
      NULL::numeric AS points_difference;
  END IF;
END;
$$ LANGUAGE plpgsql;
