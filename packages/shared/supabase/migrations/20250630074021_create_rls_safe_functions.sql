-- Functions to safely query data with RLS enabled

CREATE OR REPLACE FUNCTION get_all_players()
RETURNS SETOF players
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY SELECT * FROM players;
END;
$$;

CREATE OR REPLACE FUNCTION get_active_players()
RETURNS SETOF players
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY SELECT * FROM players WHERE is_active = true;
END;
$$;

CREATE OR REPLACE FUNCTION get_all_seasons()
RETURNS SETOF seasons
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY SELECT * FROM seasons ORDER BY start_date DESC;
END;
$$;

CREATE OR REPLACE FUNCTION get_player_details(p_player_id UUID)
RETURNS TABLE(
  profile json,
  current_season_stats json,
  match_history json[],
  seasons json[]
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY 
  SELECT 
    (SELECT row_to_json(p) FROM players p WHERE p.id = p_player_id) as profile,
    (SELECT row_to_json(s) FROM player_season_stats s WHERE s.player_id = p_player_id AND s.season_id = (SELECT id FROM seasons WHERE is_active = true LIMIT 1)) as current_season_stats,
    (SELECT array_agg(row_to_json(m)) FROM completed_matches_view m WHERE m.player_id = p_player_id) as match_history,
    (SELECT array_agg(row_to_json(se)) FROM seasons se) as seasons;
END;
$$;
