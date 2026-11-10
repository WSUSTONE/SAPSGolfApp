-- =============================================================================
-- admin_generate_playoff_matches: one-click creation of the playoff bracket's
-- team matches for a round, from the derived bracket.
--
--   round 1 -> the 4 semifinals in week playoff_start_week
--   round 2 -> the 4 finals (title/3rd/5th/7th) in week playoff_start_week + 1,
--              usable once the semis have been scored (their teams resolve).
--
-- Creates a normal is_playoff match per matchup (skipping any that already
-- exist for that team pair + week) and populates the 6 positional pairings +
-- tee times via populate_player_matches_for_match. The bracket then scores
-- itself from those matches.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_generate_playoff_matches(
  p_season_id  uuid,
  p_round      integer,
  p_course_id  uuid,
  p_match_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_season   uuid;
  v_bracket  jsonb;
  v_w1       integer;
  v_week     integer;
  v_pairs    jsonb;
  v_pair     jsonb;
  v_home     uuid;
  v_away     uuid;
  v_match_id uuid;
  v_created  integer := 0;
  v_skipped  integer := 0;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN RAISE EXCEPTION 'Admin access required'; END IF;

  IF p_round NOT IN (1, 2) THEN RAISE EXCEPTION 'round must be 1 (semis) or 2 (finals)'; END IF;
  IF p_course_id IS NULL OR p_match_date IS NULL THEN RAISE EXCEPTION 'Course and date are required'; END IF;

  v_season := COALESCE(p_season_id, (SELECT id FROM public.seasons WHERE is_active = true LIMIT 1));
  v_bracket := public.get_playoff_bracket(v_season);
  IF NOT COALESCE((v_bracket->>'exists')::boolean, false) THEN
    RAISE EXCEPTION 'No playoff bracket for this season (%).', COALESCE(v_bracket->>'reason', 'unknown');
  END IF;

  v_w1 := (v_bracket->>'week_one')::integer;
  IF p_round = 1 THEN
    v_week  := v_w1;
    v_pairs := (v_bracket->'championship'->'semis') || (v_bracket->'consolation'->'semis');
  ELSE
    v_week  := (v_bracket->>'week_two')::integer;
    v_pairs := jsonb_build_array(
      v_bracket->'championship'->'final',
      v_bracket->'championship'->'third_place',
      v_bracket->'consolation'->'fifth_place',
      v_bracket->'consolation'->'seventh_place'
    );
  END IF;

  FOR v_pair IN SELECT * FROM jsonb_array_elements(v_pairs) LOOP
    v_home := (v_pair->>'home_team_id')::uuid;
    v_away := (v_pair->>'away_team_id')::uuid;
    CONTINUE WHEN v_home IS NULL OR v_away IS NULL;

    IF EXISTS (
      SELECT 1 FROM public.matches
       WHERE season_id = v_season AND week_number = v_week
         AND ((home_team_id = v_home AND away_team_id = v_away)
           OR (home_team_id = v_away AND away_team_id = v_home))
    ) THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    INSERT INTO public.matches (season_id, week_number, home_team_id, away_team_id, course_id, date, is_playoff, status)
    VALUES (v_season, v_week, v_home, v_away, p_course_id, p_match_date, true, 'scheduled')
    RETURNING id INTO v_match_id;

    -- Build the positional pairings + tee times; don't let a population hiccup
    -- roll back the match (admin can still True Up manually).
    BEGIN
      PERFORM public.populate_player_matches_for_match(v_match_id);
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;

    v_created := v_created + 1;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'week', v_week, 'created', v_created, 'skipped', v_skipped);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_generate_playoff_matches(uuid, integer, uuid, date) TO authenticated;
