-- Checks sync_nine_and_nine_week builds entries from match rows, then that
-- finalize runs on the result and a re-sync clears it. Rolled back.
BEGIN;

-- Fixture rows only; index/statistics triggers on player_matches aren't under test.
SET LOCAL session_replication_role = replica;

DO $$
DECLARE
  v_season  uuid := gen_random_uuid();
  v_classic uuid := gen_random_uuid();
  v_course  uuid := gen_random_uuid();
  v_admin_player uuid := gen_random_uuid();
  v_admin_user   uuid := gen_random_uuid();
  v_match uuid := gen_random_uuid();
  v_p uuid[] := ARRAY[]::uuid[];
  v_pid uuid;
  v_n integer;
  v_status text;
  v_got numeric;
  v_div integer;
  i integer;
BEGIN
  INSERT INTO public.players (id, name, email, index) VALUES (v_admin_player, 'Sync Admin', 'sync-admin@test.local', 10);
  INSERT INTO auth.users (id, email) VALUES (v_admin_user, 'sync-admin@test.local');
  INSERT INTO public.player_auth_mappings (player_id, auth_user_id, email)
    SELECT v_admin_player, v_admin_user, 'sync-admin@test.local'
     WHERE NOT EXISTS (SELECT 1 FROM public.player_auth_mappings WHERE auth_user_id = v_admin_user);
  INSERT INTO public.admins (player_id) VALUES (v_admin_player);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_admin_user::text, true);

  INSERT INTO public.courses (id, name) VALUES (v_course, 'Sync Test Course');
  INSERT INTO public.seasons (id, name, start_date, end_date, is_active, scoring_version) VALUES
    (v_season,  'Sync Nine',    '2033-04-01', '2033-08-01', false, 'nine_and_nine'),
    (v_classic, 'Sync Classic', '2033-04-01', '2033-08-01', false, 'classic');

  FOR i IN 1..6 LOOP
    v_pid := gen_random_uuid();
    v_p := v_p || v_pid;
    INSERT INTO public.players (id, name, email, index) VALUES (v_pid, 'S' || i, 'sync-p' || i || '@test.local', 10);
  END LOOP;

  INSERT INTO public.matches (id, date, season_id, week_number, course_id, status)
  VALUES (v_match, '2033-05-01', v_season, 1, v_course, 'completed');

  -- Position 1: both played; p1 6.5 hole points / net 35, p2 2.5 / net 38.
  -- Position 2: p4 absent; p3 played net 36.
  -- Position 3: both absent.
  INSERT INTO public.player_matches (match_id, player_id, opponent_id, position, nine_played,
      gross_score, net_score, player_handicap, opponent_gross_score, opponent_net_score, opponent_handicap,
      points, opponent_points, player_absent, opponent_absent) VALUES
    (v_match, v_p[1], v_p[2], 1, 'front', 42, 35, 7, 46, 38, 8, 6.5, 2.5, false, false),
    (v_match, v_p[3], v_p[4], 2, 'front', 44, 36, 8, 0, 0, 9, 5, 0, false, true),
    (v_match, v_p[5], v_p[6], 3, 'front', 0, 0, 7, 0, 0, 7, 0, 0, true, true);

  -- Classic seasons are refused.
  BEGIN
    PERFORM public.sync_nine_and_nine_week(v_classic, 1);
    RAISE EXCEPTION 'FAIL: classic season was synced';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  v_n := public.sync_nine_and_nine_week(v_season, 1);
  IF v_n <> 6 THEN RAISE EXCEPTION 'FAIL: synced % entries, expected 6', v_n; END IF;

  SELECT count(*) INTO v_n FROM public.season_divisions WHERE season_id = v_season;
  IF v_n <> 6 THEN RAISE EXCEPTION 'FAIL: % divisions created, expected 6', v_n; END IF;

  -- Division follows position.
  SELECT d.division_number INTO v_div FROM public.player_round_entries e
    JOIN public.season_divisions d ON d.id = e.division_id WHERE e.player_id = v_p[3];
  IF v_div <> 2 THEN RAISE EXCEPTION 'FAIL: p3 in division %, expected 2', v_div; END IF;

  -- Statuses.
  SELECT status INTO v_status FROM public.player_round_entries WHERE player_id = v_p[1];
  IF v_status <> 'played' THEN RAISE EXCEPTION 'FAIL: p1 status %', v_status; END IF;
  SELECT status INTO v_status FROM public.player_round_entries WHERE player_id = v_p[3];
  IF v_status <> 'solo' THEN RAISE EXCEPTION 'FAIL: p3 status %, expected solo', v_status; END IF;
  SELECT status INTO v_status FROM public.player_round_entries WHERE player_id = v_p[4];
  IF v_status <> 'forfeit' THEN RAISE EXCEPTION 'FAIL: p4 status %, expected forfeit', v_status; END IF;
  SELECT status INTO v_status FROM public.player_round_entries WHERE player_id = v_p[6];
  IF v_status <> 'forfeit' THEN RAISE EXCEPTION 'FAIL: p6 status %, expected forfeit', v_status; END IF;

  -- Scores and points carried over; forfeits have no scores.
  SELECT match_points INTO v_got FROM public.player_round_entries WHERE player_id = v_p[1];
  IF v_got <> 6.5 THEN RAISE EXCEPTION 'FAIL: p1 match points %', v_got; END IF;
  SELECT net_score INTO v_got FROM public.player_round_entries WHERE player_id = v_p[2];
  IF v_got <> 38 THEN RAISE EXCEPTION 'FAIL: p2 net %', v_got; END IF;
  SELECT count(*) INTO v_n FROM public.player_round_entries WHERE player_id = v_p[4] AND gross_score IS NULL AND net_score IS NULL;
  IF v_n <> 1 THEN RAISE EXCEPTION 'FAIL: forfeit kept scores'; END IF;

  -- Finalize runs on the synced week: p3 solo gets 5 + 9 (only player in division 2).
  PERFORM public.finalize_nine_and_nine_week(v_season, 1);
  SELECT weekly_score INTO v_got FROM public.player_round_entries WHERE player_id = v_p[3];
  IF v_got <> 14 THEN RAISE EXCEPTION 'FAIL: solo weekly score %, expected 14', v_got; END IF;
  SELECT weekly_score INTO v_got FROM public.player_round_entries WHERE player_id = v_p[1];
  IF v_got <> 15.5 THEN RAISE EXCEPTION 'FAIL: p1 weekly score %, expected 15.5', v_got; END IF;

  -- Re-sync clears finalized results.
  PERFORM public.sync_nine_and_nine_week(v_season, 1);
  SELECT count(*) INTO v_n FROM public.player_round_entries WHERE season_id = v_season AND finalized_at IS NOT NULL;
  IF v_n <> 0 THEN RAISE EXCEPTION 'FAIL: re-sync left % finalized entries', v_n; END IF;

  RAISE NOTICE 'nine_and_nine_sync: all checks passed';
END $$;

ROLLBACK;
