-- Checks season_close_date and snapshot_season_end_indexes (#191). Rolled back.
BEGIN;

SET LOCAL session_replication_role = replica;

DO $$
DECLARE
  v_season uuid := gen_random_uuid();
  v_admin_player uuid := gen_random_uuid();
  v_admin_user   uuid := gen_random_uuid();
  v_p1 uuid := gen_random_uuid();
  v_p2 uuid := gen_random_uuid();
  v_n integer;
  v_d date;
  v_val numeric;
BEGIN
  INSERT INTO public.players (id, name, email, index) VALUES (v_admin_player, 'Snap Admin', 'snap-admin@test.local', 10);
  INSERT INTO auth.users (id, email) VALUES (v_admin_user, 'snap-admin@test.local');
  INSERT INTO public.player_auth_mappings (player_id, auth_user_id, email)
    SELECT v_admin_player, v_admin_user, 'snap-admin@test.local'
     WHERE NOT EXISTS (SELECT 1 FROM public.player_auth_mappings WHERE auth_user_id = v_admin_user);
  INSERT INTO public.admins (player_id) VALUES (v_admin_player);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_admin_user::text, true);

  INSERT INTO public.seasons (id, name, start_date, end_date, is_active)
  VALUES (v_season, 'Snap Season', '2036-04-01', '2036-08-10', false);

  -- Close date is end_date until a later tournament in the season moves it.
  v_d := public.season_close_date(v_season);
  IF v_d <> DATE '2036-08-10' THEN RAISE EXCEPTION 'FAIL: close date % without tournaments', v_d; END IF;
  INSERT INTO public.tournaments (name, start_date, end_date, scoring_type, season_id)
  VALUES ('Snap Year End', '2036-08-14', '2036-08-15', 'net', v_season);
  v_d := public.season_close_date(v_season);
  IF v_d <> DATE '2036-08-15' THEN RAISE EXCEPTION 'FAIL: close date %, expected the year-end tournament', v_d; END IF;

  -- Two recap players with no rounds: snapshot keeps their current index.
  INSERT INTO public.players (id, name, email, index) VALUES
    (v_p1, 'Snap One', 'snap1@test.local', 12.4),
    (v_p2, 'Snap Two', 'snap2@test.local', 7.0);
  INSERT INTO public.player_season_recap (season_id, player_id, player_name) VALUES
    (v_season, v_p1, 'Snap One'), (v_season, v_p2, 'Snap Two');
  -- A weekly row for week 1 must not block the season-end row.
  INSERT INTO public.player_index_history (player_id, season_id, week_number, index_value, source)
  VALUES (v_p1, v_season, 1, 12.0, 'admin_backfill');

  v_n := public.snapshot_season_end_indexes(v_season);
  IF v_n <> 2 THEN RAISE EXCEPTION 'FAIL: wrote % snapshots, expected 2', v_n; END IF;

  SELECT index_value INTO v_val FROM public.player_index_history
   WHERE player_id = v_p1 AND season_id = v_season AND source = 'season_end'
     AND week_number = 0 AND recorded_at::date = DATE '2036-08-15';
  IF v_val IS DISTINCT FROM 12.4 THEN RAISE EXCEPTION 'FAIL: season-end index %, expected 12.4', v_val; END IF;

  -- Snapshots are fixed: a later index change and a re-run write nothing.
  UPDATE public.players SET index = 3.3 WHERE id = v_p1;
  v_n := public.snapshot_season_end_indexes(v_season);
  IF v_n <> 0 THEN RAISE EXCEPTION 'FAIL: re-run wrote % rows', v_n; END IF;
  SELECT index_value INTO v_val FROM public.player_index_history
   WHERE player_id = v_p1 AND season_id = v_season AND source = 'season_end';
  IF v_val <> 12.4 THEN RAISE EXCEPTION 'FAIL: snapshot changed to %', v_val; END IF;

  RAISE NOTICE 'season_end_index: all checks passed';
END $$;

ROLLBACK;
