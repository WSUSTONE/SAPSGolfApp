-- Checks get_nine_and_nine_division_board: thru, gross, net with the player's
-- own handicap spread by stroke index, net to par, and statuses. Rolled back.
BEGIN;

SET LOCAL session_replication_role = replica;

DO $$
DECLARE
  v_season uuid := gen_random_uuid();
  v_course uuid := gen_random_uuid();
  v_tee    uuid := gen_random_uuid();
  v_match  uuid := gen_random_uuid();
  v_pm1    uuid := gen_random_uuid();
  v_pm2    uuid := gen_random_uuid();
  v_p uuid[] := ARRAY[]::uuid[];
  v_pid uuid;
  r record;
  i integer;
BEGIN
  INSERT INTO public.courses (id, name) VALUES (v_course, 'Board Test Course');
  INSERT INTO public.tees (id, course_id, name, slope, rating) VALUES (v_tee, v_course, 'WHITE', 120, 70.0);
  -- Front nine: par 4 on every hole, odd SIs 1,3,...,17 on holes 1..9.
  FOR i IN 1..9 LOOP
    INSERT INTO public.course_data (course_id, tee_id, course, hole_number, par, yardage, stroke_index)
    VALUES (v_course, v_tee, 'Board Test Course', i, 4, 350, 2 * i - 1);
  END LOOP;

  INSERT INTO public.seasons (id, name, start_date, end_date, is_active, scoring_version)
  VALUES (v_season, 'Board Nine', '2035-04-01', '2035-08-01', false, 'nine_and_nine');
  FOR i IN 1..4 LOOP
    v_pid := gen_random_uuid();
    v_p := v_p || v_pid;
    INSERT INTO public.players (id, name, email, index) VALUES (v_pid, 'B' || i, 'board-p' || i || '@test.local', 10);
  END LOOP;

  INSERT INTO public.matches (id, date, season_id, week_number, course_id, status)
  VALUES (v_match, '2035-05-01', v_season, 1, v_course, 'in_progress');
  -- Position 1: B1 (hcp 3) v B2 (hcp 11). Position 2: B3 plays, B4 absent.
  INSERT INTO public.player_matches (id, match_id, player_id, opponent_id, position, nine_played,
      player_tee_id, opponent_tee_id, player_handicap, opponent_handicap, player_absent, opponent_absent) VALUES
    (v_pm1, v_match, v_p[1], v_p[2], 1, 'front', v_tee, v_tee, 3, 11, false, false),
    (v_pm2, v_match, v_p[3], v_p[4], 2, 'front', v_tee, v_tee, 5, 5, false, true);

  -- B1 thru 4 holes (5,4,5,4 = 18); B2 all 9 holes of 6 (54). B3 thru 2 (4,4).
  INSERT INTO public.scores (id, match_id, p_hole1, p_hole2, p_hole3, p_hole4,
      o_hole1, o_hole2, o_hole3, o_hole4, o_hole5, o_hole6, o_hole7, o_hole8, o_hole9) VALUES
    (v_pm1, v_match, 5, 4, 5, 4, 6, 6, 6, 6, 6, 6, 6, 6, 6);
  INSERT INTO public.scores (id, match_id, p_hole1, p_hole2) VALUES (v_pm2, v_match, 4, 4);

  -- B1: hcp 3 → strokes on SI 1,3,5 = holes 1-3; thru 4: gross 18, net 15, par 16, -1.
  SELECT * INTO r FROM public.get_nine_and_nine_division_board(v_season, 1) WHERE player_id = v_p[1];
  IF r.thru <> 4 OR r.gross <> 18 OR r.net <> 15 OR r.par_thru <> 16 OR r.net_to_par <> -1 OR r.status <> 'playing' OR r.division <> 1 THEN
    RAISE EXCEPTION 'FAIL: B1 %', row_to_json(r);
  END IF;

  -- B2: hcp 11 → 1 on every hole + 2 extra on the lowest SIs; 54 - 11 = 43, par 36, +7.
  SELECT * INTO r FROM public.get_nine_and_nine_division_board(v_season, 1) WHERE player_id = v_p[2];
  IF r.thru <> 9 OR r.gross <> 54 OR r.net <> 43 OR r.net_to_par <> 7 OR r.status <> 'finished' THEN
    RAISE EXCEPTION 'FAIL: B2 %', row_to_json(r);
  END IF;

  -- B3 solo (opponent absent): hcp 5, strokes on holes 1-5; thru 2: 8 - 2 = 6, par 8, -2.
  SELECT * INTO r FROM public.get_nine_and_nine_division_board(v_season, 1) WHERE player_id = v_p[3];
  IF r.status <> 'solo' OR r.thru <> 2 OR r.net <> 6 OR r.net_to_par <> -2 OR r.division <> 2 THEN
    RAISE EXCEPTION 'FAIL: B3 %', row_to_json(r);
  END IF;

  -- B4 forfeit: no scores shown.
  SELECT * INTO r FROM public.get_nine_and_nine_division_board(v_season, 1) WHERE player_id = v_p[4];
  IF r.status <> 'forfeit' OR r.gross IS NOT NULL OR r.net IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: B4 %', row_to_json(r);
  END IF;

  RAISE NOTICE 'nine_and_nine_division_board: all checks passed';
END $$;

ROLLBACK;
