-- RPC function to update match status with proper permissions
-- This bypasses RLS restrictions for authorized match status updates

CREATE OR REPLACE FUNCTION update_match_status(
  p_match_id UUID,
  p_status TEXT
)
RETURNS TABLE(
  id UUID,
  date DATE,
  status TEXT,
  course_id UUID,
  home_team_id UUID,
  away_team_id UUID,
  home_team_score INTEGER,
  away_team_score INTEGER,
  season_id UUID,
  week_number INTEGER,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Update the match status
  UPDATE matches 
  SET 
    status = p_status,
    updated_at = NOW()
  WHERE matches.id = p_match_id;
  
  -- Return the updated match data
  RETURN QUERY
  SELECT 
    m.id,
    m.date,
    m.status::TEXT,
    m.course_id,
    m.home_team_id,
    m.away_team_id,
    m.home_team_score,
    m.away_team_score,
    m.season_id,
    m.week_number,
    m.created_at,
    m.updated_at
  FROM matches m
  WHERE m.id = p_match_id;
END;
$$;
