-- ============================================================================
-- Mini Cup 2025 Test Tournament Data
-- ============================================================================
-- A complete test tournament with:
-- - 2 teams, 4 players each (8 total)
-- - 2 days, 2 sessions per day
-- - Day 1: Shamble (AM) + Best Ball (PM) - 2 matches each = 4 points
-- - Day 2: Singles (AM) + Singles (PM) - 4 matches each = 8 points
-- - Total: 12 points (1 pt per match win, 0.5 for tie)
-- - First to 6.5 wins (6 for defending champ)
-- ============================================================================

BEGIN;

-- ============================================================================
-- 0. Add is_test column to tournaments table (if not exists)
-- ============================================================================
-- This allows filtering out test tournaments from user-facing views

ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.tournaments.is_test IS 
  'Flag to mark test tournaments that should be hidden from regular users';

-- ============================================================================
-- 1. Get existing course and season (use first available)
-- ============================================================================

DO $$
DECLARE
  v_course_id uuid;
  v_season_id uuid;
  v_tee_id uuid;
  v_tee_slope numeric;
  v_tee_rating numeric;
  v_tournament_id uuid;
  v_team1_id uuid;  -- Defending Champions
  v_team2_id uuid;  -- Challengers
  v_day1_id uuid;
  v_day2_id uuid;
  v_session_d1s1_id uuid;  -- Day 1 Session 1 (Shamble)
  v_session_d1s2_id uuid;  -- Day 1 Session 2 (Best Ball)
  v_session_d2s1_id uuid;  -- Day 2 Session 1 (Singles)
  v_session_d2s2_id uuid;  -- Day 2 Session 2 (Singles)
  v_player_ids uuid[];
  v_tp_ids uuid[];  -- tournament_player IDs
  v_player_handicaps numeric[];
  v_i integer;
  v_player_record record;
  v_temp_id uuid;
BEGIN
  -- Get first available course with tees
  SELECT c.id INTO v_course_id
  FROM public.courses c
  WHERE EXISTS (SELECT 1 FROM public.tees t WHERE t.course_id = c.id)
  LIMIT 1;
  
  IF v_course_id IS NULL THEN
    RAISE EXCEPTION 'No course with tees found. Please create a course first.';
  END IF;
  
  -- Get a tee for this course
  SELECT id, slope, rating INTO v_tee_id, v_tee_slope, v_tee_rating
  FROM public.tees
  WHERE course_id = v_course_id
  LIMIT 1;
  
  -- Get current active season
  SELECT id INTO v_season_id
  FROM public.seasons
  WHERE is_active = true
  LIMIT 1;
  
  IF v_season_id IS NULL THEN
    -- Get any season
    SELECT id INTO v_season_id FROM public.seasons LIMIT 1;
  END IF;
  
  IF v_season_id IS NULL THEN
    RAISE EXCEPTION 'No season found. Please create a season first.';
  END IF;
  
  -- Get 8 random players with their 9-hole indexes
  -- We'll double the index for 18-hole tournament handicap
  v_player_ids := ARRAY[]::uuid[];
  v_player_handicaps := ARRAY[]::numeric[];
  
  FOR v_player_record IN 
    SELECT p.id, COALESCE(p.index, 10) as nine_hole_index
    FROM public.players p
    WHERE p.is_active = true
    ORDER BY random()
    LIMIT 8
  LOOP
    v_player_ids := array_append(v_player_ids, v_player_record.id);
    -- Double the 9-hole index for 18-hole tournament handicap
    v_player_handicaps := array_append(v_player_handicaps, v_player_record.nine_hole_index * 2);
  END LOOP;
  
  IF array_length(v_player_ids, 1) < 8 THEN
    RAISE EXCEPTION 'Need at least 8 active players. Found only %', array_length(v_player_ids, 1);
  END IF;
  
  RAISE NOTICE 'Using course: %, tee: %, season: %', v_course_id, v_tee_id, v_season_id;
  RAISE NOTICE 'Players: %', v_player_ids;
  RAISE NOTICE '18-hole handicaps: %', v_player_handicaps;

  -- ============================================================================
  -- 2. Create Tournament
  -- ============================================================================
  
  INSERT INTO public.tournaments (
    name,
    description,
    season_id,
    course_id,
    start_date,
    end_date,
    status,
    scoring_type,
    format_category,
    format_subtype,
    is_test
  ) VALUES (
    'Mini Cup 2025',
    'Test tournament: 2 teams, 4 players each, 2 days, 4 sessions, 12 total points',
    v_season_id,
    v_course_id,
    CURRENT_DATE,
    CURRENT_DATE + 1,
    'scheduled',
    'net',
    'team',
    'team_cup_play',
    true  -- Mark as test tournament
  )
  RETURNING id INTO v_tournament_id;
  
  RAISE NOTICE 'Created tournament: %', v_tournament_id;

  -- ============================================================================
  -- 3. Create Tournament Team Config
  -- ============================================================================
  
  INSERT INTO public.tournament_team_configs (
    tournament_id,
    team_size,
    total_teams,
    roster_type,
    points_rule,
    allow_substitutions,
    total_points_available,
    default_points_to_win,
    defending_champion_advantage,
    last_champion
  ) VALUES (
    v_tournament_id,
    4,  -- 4 players per team roster
    2,  -- 2 teams
    'fixed',
    '{"win": 1, "tie": 0.5, "loss": 0}'::jsonb,
    false,
    12,    -- Total points available (12 matches x 1 pt each)
    6.5,   -- Points to win (challenger)
    0.5,   -- Defending champ advantage (needs 6)
    'Team Alpha'
  );

  -- ============================================================================
  -- 4. Create Tournament Teams
  -- ============================================================================
  
  -- Team 1: Defending Champions (needs 7.5 points to win)
  INSERT INTO public.tournament_teams (
    tournament_id,
    name,
    position,
    points_to_win,
    is_defending_champion,
    current_points
  ) VALUES (
    v_tournament_id,
    'Team Alpha',
    1,
    6,     -- Defending champ needs fewer points (6.5 - 0.5 advantage)
    true,
    0
  )
  RETURNING id INTO v_team1_id;
  
  -- Team 2: Challengers (needs 8 points to win)
  INSERT INTO public.tournament_teams (
    tournament_id,
    name,
    position,
    points_to_win,
    is_defending_champion,
    current_points
  ) VALUES (
    v_tournament_id,
    'Team Beta',
    2,
    6.5,   -- Challenger needs to reach 6.5 points
    false,
    0
  )
  RETURNING id INTO v_team2_id;
  
  RAISE NOTICE 'Created teams: Alpha=%, Beta=%', v_team1_id, v_team2_id;

  -- ============================================================================
  -- 5. Create Tournament Players (assign to teams)
  -- ============================================================================
  
  v_tp_ids := ARRAY[]::uuid[];
    
    -- Players 1-4 go to Team Alpha
    FOR v_i IN 1..4 LOOP
      INSERT INTO public.tournament_players (
        tournament_id,
        team_id,
        player_id,
        position,
        index_override,  -- 18-hole tournament handicap override
        is_active
      ) VALUES (
        v_tournament_id,
        v_team1_id,
        v_player_ids[v_i],
        v_i,
        v_player_handicaps[v_i],
        true
      )
      RETURNING id INTO v_temp_id;
      v_tp_ids := array_append(v_tp_ids, v_temp_id);
    END LOOP;
    
    -- Players 5-8 go to Team Beta
    FOR v_i IN 5..8 LOOP
      INSERT INTO public.tournament_players (
        tournament_id,
        team_id,
        player_id,
        position,
        index_override,  -- 18-hole tournament handicap override
        is_active
      ) VALUES (
        v_tournament_id,
        v_team2_id,
        v_player_ids[v_i],
        v_i - 4,
        v_player_handicaps[v_i],
        true
      )
      RETURNING id INTO v_temp_id;
      v_tp_ids := array_append(v_tp_ids, v_temp_id);
    END LOOP;
  
  RAISE NOTICE 'Created tournament players: %', v_tp_ids;

  -- ============================================================================
  -- 6. Create Tournament Days
  -- ============================================================================
  
  -- Day 1
  INSERT INTO public.tournament_days (
    tournament_id,
    day_number,
    date,
    course_id,
    sessions_count
  ) VALUES (
    v_tournament_id,
    1,
    CURRENT_DATE,
    v_course_id,
    2
  )
  RETURNING id INTO v_day1_id;
  
  -- Day 2
  INSERT INTO public.tournament_days (
    tournament_id,
    day_number,
    date,
    course_id,
    sessions_count
  ) VALUES (
    v_tournament_id,
    2,
    CURRENT_DATE + 1,
    v_course_id,
    2
  )
  RETURNING id INTO v_day2_id;
  
  RAISE NOTICE 'Created days: Day1=%, Day2=%', v_day1_id, v_day2_id;

  -- ============================================================================
  -- 7. Create Tournament Sessions
  -- ============================================================================
  
  -- Day 1, Session 1: Shamble (2 matches x 2 points = 4 points)
  INSERT INTO public.tournament_sessions (
    tournament_day_id,
    session_number,
    name,
    match_format,
    course_id,
    is_team_format,
    max_matches,
    points_per_match
  ) VALUES (
    v_day1_id,
    1,
    'Day 1 Morning - Shamble',
    'shamble',
    v_course_id,
    true,
    2,
    1  -- 1 point per match (0.5 for tie)
  )
  RETURNING id INTO v_session_d1s1_id;
  
  -- Day 1, Session 2: Best Ball (2 matches x 2 points = 4 points)
  INSERT INTO public.tournament_sessions (
    tournament_day_id,
    session_number,
    name,
    match_format,
    course_id,
    is_team_format,
    max_matches,
    points_per_match
  ) VALUES (
    v_day1_id,
    2,
    'Day 1 Afternoon - Best Ball',
    'best_ball',
    v_course_id,
    true,
    2,
    1  -- 1 point per match (0.5 for tie)
  )
  RETURNING id INTO v_session_d1s2_id;
  
  -- Day 2, Session 1: Singles (4 matches x 1 point = 4 points)
  INSERT INTO public.tournament_sessions (
    tournament_day_id,
    session_number,
    name,
    match_format,
    course_id,
    is_team_format,
    max_matches,
    points_per_match
  ) VALUES (
    v_day2_id,
    1,
    'Day 2 Morning - Singles',
    'singles',
    v_course_id,
    false,  -- Individual matches
    4,
    1  -- 1 point per match
  )
  RETURNING id INTO v_session_d2s1_id;
  
  -- Day 2, Session 2: Singles (4 matches x 1 point = 4 points)
  INSERT INTO public.tournament_sessions (
    tournament_day_id,
    session_number,
    name,
    match_format,
    course_id,
    is_team_format,
    max_matches,
    points_per_match
  ) VALUES (
    v_day2_id,
    2,
    'Day 2 Afternoon - Singles',
    'singles',
    v_course_id,
    false,  -- Individual matches
    4,
    1  -- 1 point per match
  )
  RETURNING id INTO v_session_d2s2_id;
  
  RAISE NOTICE 'Created sessions: D1S1=%, D1S2=%, D2S1=%, D2S2=%', 
    v_session_d1s1_id, v_session_d1s2_id, v_session_d2s1_id, v_session_d2s2_id;

  -- ============================================================================
  -- 8. Create Session Matches (Pairings)
  -- ============================================================================
  
  -- Helper function to build player metadata
  -- Day 1, Session 1: Shamble - 2 matches (2v2)
  -- Match 1: Alpha P1+P2 vs Beta P1+P2
  INSERT INTO public.tournament_session_matches (
    tournament_id,
    tournament_day_id,
    tournament_session_id,
    sequence_number,
    home_team_id,
    away_team_id,
    match_format,
    course_id,
    points_per_match,
    metadata
  ) VALUES (
    v_tournament_id,
    v_day1_id,
    v_session_d1s1_id,
    1,
    v_team1_id,
    v_team2_id,
    'shamble',
    v_course_id,
    1,
    jsonb_build_object(
      'home_team_id', v_team1_id,
      'away_team_id', v_team2_id,
      'home_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[1], 'player_id', v_player_ids[1], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[1]),
        jsonb_build_object('tournament_player_id', v_tp_ids[2], 'player_id', v_player_ids[2], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[2])
      ),
      'away_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[5], 'player_id', v_player_ids[5], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[5]),
        jsonb_build_object('tournament_player_id', v_tp_ids[6], 'player_id', v_player_ids[6], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[6])
      )
    )
  );
  
  -- Match 2: Alpha P3+P4 vs Beta P3+P4
  INSERT INTO public.tournament_session_matches (
    tournament_id,
    tournament_day_id,
    tournament_session_id,
    sequence_number,
    home_team_id,
    away_team_id,
    match_format,
    course_id,
    points_per_match,
    metadata
  ) VALUES (
    v_tournament_id,
    v_day1_id,
    v_session_d1s1_id,
    2,
    v_team1_id,
    v_team2_id,
    'shamble',
    v_course_id,
    1,
    jsonb_build_object(
      'home_team_id', v_team1_id,
      'away_team_id', v_team2_id,
      'home_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[3], 'player_id', v_player_ids[3], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[3]),
        jsonb_build_object('tournament_player_id', v_tp_ids[4], 'player_id', v_player_ids[4], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[4])
      ),
      'away_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[7], 'player_id', v_player_ids[7], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[7]),
        jsonb_build_object('tournament_player_id', v_tp_ids[8], 'player_id', v_player_ids[8], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[8])
      )
    )
  );

  -- Day 1, Session 2: Best Ball - 2 matches (2v2)
  -- Match 1: Alpha P1+P3 vs Beta P1+P3
  INSERT INTO public.tournament_session_matches (
    tournament_id,
    tournament_day_id,
    tournament_session_id,
    sequence_number,
    home_team_id,
    away_team_id,
    match_format,
    course_id,
    points_per_match,
    metadata
  ) VALUES (
    v_tournament_id,
    v_day1_id,
    v_session_d1s2_id,
    1,
    v_team1_id,
    v_team2_id,
    'best_ball',
    v_course_id,
    1,
    jsonb_build_object(
      'home_team_id', v_team1_id,
      'away_team_id', v_team2_id,
      'home_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[1], 'player_id', v_player_ids[1], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[1]),
        jsonb_build_object('tournament_player_id', v_tp_ids[3], 'player_id', v_player_ids[3], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[3])
      ),
      'away_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[5], 'player_id', v_player_ids[5], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[5]),
        jsonb_build_object('tournament_player_id', v_tp_ids[7], 'player_id', v_player_ids[7], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[7])
      )
    )
  );
  
  -- Match 2: Alpha P2+P4 vs Beta P2+P4
  INSERT INTO public.tournament_session_matches (
    tournament_id,
    tournament_day_id,
    tournament_session_id,
    sequence_number,
    home_team_id,
    away_team_id,
    match_format,
    course_id,
    points_per_match,
    metadata
  ) VALUES (
    v_tournament_id,
    v_day1_id,
    v_session_d1s2_id,
    2,
    v_team1_id,
    v_team2_id,
    'best_ball',
    v_course_id,
    1,
    jsonb_build_object(
      'home_team_id', v_team1_id,
      'away_team_id', v_team2_id,
      'home_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[2], 'player_id', v_player_ids[2], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[2]),
        jsonb_build_object('tournament_player_id', v_tp_ids[4], 'player_id', v_player_ids[4], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[4])
      ),
      'away_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[6], 'player_id', v_player_ids[6], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[6]),
        jsonb_build_object('tournament_player_id', v_tp_ids[8], 'player_id', v_player_ids[8], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[8])
      )
    )
  );

  -- Day 2, Session 1: Singles - 4 matches (1v1)
  -- Match 1: Alpha P1 vs Beta P1
  INSERT INTO public.tournament_session_matches (
    tournament_id,
    tournament_day_id,
    tournament_session_id,
    sequence_number,
    home_team_id,
    away_team_id,
    match_format,
    course_id,
    points_per_match,
    metadata
  ) VALUES (
    v_tournament_id,
    v_day2_id,
    v_session_d2s1_id,
    1,
    v_team1_id,
    v_team2_id,
    'singles',
    v_course_id,
    1,
    jsonb_build_object(
      'home_team_id', v_team1_id,
      'away_team_id', v_team2_id,
      'home_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[1], 'player_id', v_player_ids[1], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[1])
      ),
      'away_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[5], 'player_id', v_player_ids[5], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[5])
      )
    )
  );
  
  -- Match 2: Alpha P2 vs Beta P2
  INSERT INTO public.tournament_session_matches (
    tournament_id,
    tournament_day_id,
    tournament_session_id,
    sequence_number,
    home_team_id,
    away_team_id,
    match_format,
    course_id,
    points_per_match,
    metadata
  ) VALUES (
    v_tournament_id,
    v_day2_id,
    v_session_d2s1_id,
    2,
    v_team1_id,
    v_team2_id,
    'singles',
    v_course_id,
    1,
    jsonb_build_object(
      'home_team_id', v_team1_id,
      'away_team_id', v_team2_id,
      'home_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[2], 'player_id', v_player_ids[2], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[2])
      ),
      'away_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[6], 'player_id', v_player_ids[6], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[6])
      )
    )
  );
  
  -- Match 3: Alpha P3 vs Beta P3
  INSERT INTO public.tournament_session_matches (
    tournament_id,
    tournament_day_id,
    tournament_session_id,
    sequence_number,
    home_team_id,
    away_team_id,
    match_format,
    course_id,
    points_per_match,
    metadata
  ) VALUES (
    v_tournament_id,
    v_day2_id,
    v_session_d2s1_id,
    3,
    v_team1_id,
    v_team2_id,
    'singles',
    v_course_id,
    1,
    jsonb_build_object(
      'home_team_id', v_team1_id,
      'away_team_id', v_team2_id,
      'home_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[3], 'player_id', v_player_ids[3], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[3])
      ),
      'away_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[7], 'player_id', v_player_ids[7], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[7])
      )
    )
  );
  
  -- Match 4: Alpha P4 vs Beta P4
  INSERT INTO public.tournament_session_matches (
    tournament_id,
    tournament_day_id,
    tournament_session_id,
    sequence_number,
    home_team_id,
    away_team_id,
    match_format,
    course_id,
    points_per_match,
    metadata
  ) VALUES (
    v_tournament_id,
    v_day2_id,
    v_session_d2s1_id,
    4,
    v_team1_id,
    v_team2_id,
    'singles',
    v_course_id,
    1,
    jsonb_build_object(
      'home_team_id', v_team1_id,
      'away_team_id', v_team2_id,
      'home_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[4], 'player_id', v_player_ids[4], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[4])
      ),
      'away_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[8], 'player_id', v_player_ids[8], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[8])
      )
    )
  );

  -- Day 2, Session 2: Singles - 4 matches (1v1) - reverse pairings
  -- Match 1: Alpha P1 vs Beta P4
  INSERT INTO public.tournament_session_matches (
    tournament_id,
    tournament_day_id,
    tournament_session_id,
    sequence_number,
    home_team_id,
    away_team_id,
    match_format,
    course_id,
    points_per_match,
    metadata
  ) VALUES (
    v_tournament_id,
    v_day2_id,
    v_session_d2s2_id,
    1,
    v_team1_id,
    v_team2_id,
    'singles',
    v_course_id,
    1,
    jsonb_build_object(
      'home_team_id', v_team1_id,
      'away_team_id', v_team2_id,
      'home_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[1], 'player_id', v_player_ids[1], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[1])
      ),
      'away_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[8], 'player_id', v_player_ids[8], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[8])
      )
    )
  );
  
  -- Match 2: Alpha P2 vs Beta P3
  INSERT INTO public.tournament_session_matches (
    tournament_id,
    tournament_day_id,
    tournament_session_id,
    sequence_number,
    home_team_id,
    away_team_id,
    match_format,
    course_id,
    points_per_match,
    metadata
  ) VALUES (
    v_tournament_id,
    v_day2_id,
    v_session_d2s2_id,
    2,
    v_team1_id,
    v_team2_id,
    'singles',
    v_course_id,
    1,
    jsonb_build_object(
      'home_team_id', v_team1_id,
      'away_team_id', v_team2_id,
      'home_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[2], 'player_id', v_player_ids[2], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[2])
      ),
      'away_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[7], 'player_id', v_player_ids[7], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[7])
      )
    )
  );
  
  -- Match 3: Alpha P3 vs Beta P2
  INSERT INTO public.tournament_session_matches (
    tournament_id,
    tournament_day_id,
    tournament_session_id,
    sequence_number,
    home_team_id,
    away_team_id,
    match_format,
    course_id,
    points_per_match,
    metadata
  ) VALUES (
    v_tournament_id,
    v_day2_id,
    v_session_d2s2_id,
    3,
    v_team1_id,
    v_team2_id,
    'singles',
    v_course_id,
    1,
    jsonb_build_object(
      'home_team_id', v_team1_id,
      'away_team_id', v_team2_id,
      'home_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[3], 'player_id', v_player_ids[3], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[3])
      ),
      'away_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[6], 'player_id', v_player_ids[6], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[6])
      )
    )
  );
  
  -- Match 4: Alpha P4 vs Beta P1
  INSERT INTO public.tournament_session_matches (
    tournament_id,
    tournament_day_id,
    tournament_session_id,
    sequence_number,
    home_team_id,
    away_team_id,
    match_format,
    course_id,
    points_per_match,
    metadata
  ) VALUES (
    v_tournament_id,
    v_day2_id,
    v_session_d2s2_id,
    4,
    v_team1_id,
    v_team2_id,
    'singles',
    v_course_id,
    1,
    jsonb_build_object(
      'home_team_id', v_team1_id,
      'away_team_id', v_team2_id,
      'home_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[4], 'player_id', v_player_ids[4], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[4])
      ),
      'away_players', jsonb_build_array(
        jsonb_build_object('tournament_player_id', v_tp_ids[5], 'player_id', v_player_ids[5], 'tee_id', v_tee_id, 'tee_slope', v_tee_slope, 'tee_rating', v_tee_rating, 'handicap', v_player_handicaps[5])
      )
    )
  );

  RAISE NOTICE '============================================';
  RAISE NOTICE 'Mini Cup 2025 Test Tournament Created!';
  RAISE NOTICE '============================================';
  RAISE NOTICE 'Tournament ID: %', v_tournament_id;
  RAISE NOTICE 'Team Alpha (Defending Champs, needs 7.5 pts): %', v_team1_id;
  RAISE NOTICE 'Team Beta (Challengers, needs 8 pts): %', v_team2_id;
  RAISE NOTICE '';
  RAISE NOTICE 'Schedule:';
  RAISE NOTICE '  Day 1 (%)', CURRENT_DATE;
  RAISE NOTICE '    Session 1: Shamble (2 matches x 1 pt = 2 pts)';
  RAISE NOTICE '    Session 2: Best Ball (2 matches x 1 pt = 2 pts)';
  RAISE NOTICE '  Day 2 (%)', CURRENT_DATE + 1;
  RAISE NOTICE '    Session 1: Singles (4 matches x 1 pt = 4 pts)';
  RAISE NOTICE '    Session 2: Singles (4 matches x 1 pt = 4 pts)';
  RAISE NOTICE '';
  RAISE NOTICE 'Total: 12 matches, 12 points available (1 pt win, 0.5 tie)';
  RAISE NOTICE '============================================';

END $$;

COMMIT;
