-- Checks match completion points: 9 and 9 seasons drop the low-net bonus and
-- give 5 for an absent opponent; classic seasons keep the bonus and 8. Rolled back.
BEGIN;

-- Fixture rows only; index/statistics triggers on player_matches aren't under test.
SET LOCAL session_replication_role = replica;

DO $$
DECLARE
  v_nine    uuid := gen_random_uuid();
  v_classic uuid := gen_random_uuid();
  v_course  uuid := gen_random_uuid();
  v_admin_player uuid := gen_random_uuid();
  v_admin_user   uuid := gen_random_uuid();
  v_m_nine    uuid := gen_random_uuid();
  v_m_classic uuid := gen_random_uuid();
  v_p uuid[] := ARRAY[]::uuid[];
  v_pid uuid;
  v_pm_win uuid := gen_random_uuid();
  v_pm_tie uuid := gen_random_uuid();
  v_pm_solo uuid := gen_random_uuid();
  v_pm_mark uuid := gen_random_uuid();
  v_pm_classic uuid := gen_random_uuid();
  v_pm_classic_absent uuid := gen_random_uuid();
  v_pts numeric;
  v_opp numeric;
  v_res jsonb;
  i integer;
BEGIN
  INSERT INTO public.players (id, name, email, index) VALUES (v_admin_player, 'Points Admin', 'points-admin@test.local', 10);
  INSERT INTO auth.users (id, email) VALUES (v_admin_user, 'points-admin@test.local');
  INSERT INTO public.player_auth_mappings (player_id, auth_user_id, email)
    SELECT v_admin_player, v_admin_user, 'points-admin@test.local'
     WHERE NOT EXISTS (SELECT 1 FROM public.player_auth_mappings WHERE auth_user_id = v_admin_user);
  INSERT INTO public.admins (player_id) VALUES (v_admin_player);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_admin_user::text, true);

  INSERT INTO public.courses (id, name) VALUES (v_course, 'Points Test Course');
  INSERT INTO public.seasons (id, name, start_date, end_date, is_active, scoring_version) VALUES
    (v_nine,    'Points Nine',    '2034-04-01', '2034-08-01', false, 'nine_and_nine'),
    (v_classic, 'Points Classic', '2034-04-01', '2034-08-01', false, 'classic');

  FOR i IN 1..12 LOOP
    v_pid := gen_random_uuid();
    v_p := v_p || v_pid;
    INSERT INTO public.players (id, name, email, index) VALUES (v_pid, 'P' || i, 'points-p' || i || '@test.local', 10);
  END LOOP;

  INSERT INTO public.matches (id, date, season_id, week_number, course_id, status) VALUES
    (v_m_nine,    '2034-05-01', v_nine,    1, v_course, 'in_progress'),
    (v_m_classic, '2034-05-01', v_classic, 1, v_course, 'in_progress');

  INSERT INTO public.player_matches (id, match_id, player_id, opponent_id, position, nine_played, player_handicap, opponent_handicap) VALUES
    (v_pm_win,            v_m_nine,    v_p[1],  v_p[2],  1, 'front', 7, 8),
    (v_pm_tie,            v_m_nine,    v_p[3],  v_p[4],  2, 'front', 7, 7),
    (v_pm_solo,           v_m_nine,    v_p[5],  v_p[6],  3, 'front', 7, 7),
    (v_pm_mark,           v_m_nine,    v_p[7],  v_p[8],  4, 'front', 7, 7),
    (v_pm_classic,        v_m_classic, v_p[9],  v_p[10], 1, 'front', 7, 8),
    (v_pm_classic_absent, v_m_classic, v_p[11], v_p[12], 2, 'front', 7, 7);

  -- 9 and 9, low net: client sends 6.5 + 3 / 2.5; stored as hole points only.
  v_res := public.update_player_match_totals(v_pm_win, 42, 35, 46, 38, 9.5, 2.5);
  IF NOT (v_res->>'success')::boolean THEN RAISE EXCEPTION 'FAIL: win completion %', v_res; END IF;
  SELECT points, opponent_points INTO v_pts, v_opp FROM public.player_matches WHERE id = v_pm_win;
  IF v_pts <> 6.5 OR v_opp <> 2.5 THEN RAISE EXCEPTION 'FAIL: 9&9 win stored % / %, expected 6.5 / 2.5', v_pts, v_opp; END IF;

  -- 9 and 9, tied net: 1.5 comes off each side.
  PERFORM public.update_player_match_totals(v_pm_tie, 43, 36, 43, 36, 6, 4);
  SELECT points, opponent_points INTO v_pts, v_opp FROM public.player_matches WHERE id = v_pm_tie;
  IF v_pts <> 4.5 OR v_opp <> 2.5 THEN RAISE EXCEPTION 'FAIL: 9&9 tie stored % / %, expected 4.5 / 2.5', v_pts, v_opp; END IF;

  -- 9 and 9, opponent absent: solo player gets 5, not 8.
  PERFORM public.update_player_match_totals(v_pm_solo, 44, 37, 0, 0, 8, 0, false, true);
  SELECT points, opponent_points INTO v_pts, v_opp FROM public.player_matches WHERE id = v_pm_solo;
  IF v_pts <> 5 OR v_opp <> 0 THEN RAISE EXCEPTION 'FAIL: 9&9 solo stored % / %, expected 5 / 0', v_pts, v_opp; END IF;

  -- 9 and 9, marking the player absent gives the opponent 5.
  v_res := public.mark_player_absent(v_pm_mark, false);
  IF NOT (v_res->>'success')::boolean THEN RAISE EXCEPTION 'FAIL: mark absent %', v_res; END IF;
  SELECT points, opponent_points INTO v_pts, v_opp FROM public.player_matches WHERE id = v_pm_mark;
  IF v_pts <> 0 OR v_opp <> 5 THEN RAISE EXCEPTION 'FAIL: 9&9 mark absent stored % / %, expected 0 / 5', v_pts, v_opp; END IF;

  -- Classic is unchanged: bonus kept, absent opponent worth 8.
  PERFORM public.update_player_match_totals(v_pm_classic, 42, 35, 46, 38, 9.5, 2.5);
  SELECT points, opponent_points INTO v_pts, v_opp FROM public.player_matches WHERE id = v_pm_classic;
  IF v_pts <> 9.5 OR v_opp <> 2.5 THEN RAISE EXCEPTION 'FAIL: classic stored % / %, expected 9.5 / 2.5', v_pts, v_opp; END IF;

  PERFORM public.update_player_match_totals(v_pm_classic_absent, 44, 37, 0, 0, 8, 0, false, true);
  SELECT points INTO v_pts FROM public.player_matches WHERE id = v_pm_classic_absent;
  IF v_pts <> 8 THEN RAISE EXCEPTION 'FAIL: classic absent stored %, expected 8', v_pts; END IF;

  RAISE NOTICE 'nine_and_nine_match_points: all checks passed';
END $$;

ROLLBACK;
