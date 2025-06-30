DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'nine_played') THEN
        CREATE TYPE public.nine_played AS ENUM ('front', 'back');
    END IF;
END$$;

-- Functions to safely query dashboard data with RLS enabled

CREATE OR REPLACE FUNCTION get_player_team_info(p_player_id UUID)
RETURNS TABLE(team_id UUID, team_name TEXT, player_position INT)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY 
  SELECT t.id, t.name, tp.position
  FROM teams t
  JOIN team_players tp ON t.id = tp.team_id
  WHERE tp.player_id = p_player_id
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION get_player_leaderboard_stats(p_player_id UUID)
RETURNS TABLE(player_id UUID, rank BIGINT, points NUMERIC, total_players BIGINT, team_rank BIGINT, position_in_team INT, handicap NUMERIC, team_id UUID, team_name TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    s.player_id,
    s.rank,
    s.total_points as points,
    (SELECT count(*) FROM leaderboard_view) as total_players,
    s.team_rank,
    s.position_in_team,
    s.player_handicap as handicap,
    s.team_id,
    s.team_name
  FROM leaderboard_view s
  WHERE s.player_id = p_player_id;
END;
$$;

CREATE OR REPLACE FUNCTION get_next_upcoming_match(p_player_id UUID)
RETURNS TABLE(
  id UUID,
  match_id UUID,
  date TEXT,
  course TEXT,
  opponent_id UUID,
  opponent_team_name TEXT,
  opponent_player_name TEXT,
  tee_time TEXT,
  nine_played public.nine_played,
  season_id UUID,
  season_name TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_team_id UUID;
  v_match RECORD;
  v_player_match RECORD;
  v_opponent_team_id UUID;
  v_course_name TEXT;
  v_opponent_name TEXT;
  v_opponent_team_name TEXT;
  v_season_name TEXT;
BEGIN
  -- Get player's team
  SELECT team_id INTO v_team_id FROM team_players WHERE player_id = p_player_id LIMIT 1;

  IF v_team_id IS NULL THEN
    RETURN;
  END IF;

  -- Find the next upcoming match for the player's team
  SELECT m.id, m.date, m.course_id, m.season_id, m.home_team_id, m.away_team_id 
  INTO v_match
  FROM matches m
  WHERE (m.home_team_id = v_team_id OR m.away_team_id = v_team_id)
  AND m.status IN ('Scheduled', 'Pending')
  ORDER BY m.date ASC
  LIMIT 1;

  IF v_match IS NULL THEN
    RETURN;
  END IF;

  -- Fetch the specific player_match record
  SELECT pm.id, pm.opponent_id, pm.tee_time, pm.nine_played
  INTO v_player_match
  FROM player_matches pm
  WHERE pm.match_id = v_match.id AND pm.player_id = p_player_id
  LIMIT 1;

  IF v_player_match IS NULL THEN
    RETURN;
  END IF;

  -- Determine opponent's team ID
  v_opponent_team_id := CASE WHEN v_team_id = v_match.home_team_id THEN v_match.away_team_id ELSE v_match.home_team_id END;

  -- Fetch additional details
  SELECT c.name INTO v_course_name FROM courses c WHERE c.id = v_match.course_id;
  SELECT p.name INTO v_opponent_name FROM players p WHERE p.id = v_player_match.opponent_id;
  SELECT t.name INTO v_opponent_team_name FROM teams t WHERE t.id = v_opponent_team_id;
  SELECT s.name INTO v_season_name FROM seasons s WHERE s.id = v_match.season_id;

  -- Return the result
  RETURN QUERY SELECT 
    v_player_match.id,
    v_match.id,
    v_match.date::text,
    v_course_name,
    v_player_match.opponent_id,
    v_opponent_team_name,
    v_opponent_name,
    v_player_match.tee_time::text,
    v_player_match.nine_played,
    v_match.season_id,
    v_season_name;
END;
$$;
