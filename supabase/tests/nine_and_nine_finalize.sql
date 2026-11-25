-- Checks finalize_nine_and_nine_week against the worked examples in
-- docs/rules/saps-2027-nine-and-nine.md. Runs in a transaction and rolls back.
-- CI: psql <local db url> -v ON_ERROR_STOP=1 -f supabase/tests/nine_and_nine_finalize.sql
BEGIN;

DO $$
DECLARE
  v_season  uuid := gen_random_uuid();
  v_classic uuid := gen_random_uuid();
  v_admin_player uuid := gen_random_uuid();
  v_admin_user   uuid := gen_random_uuid();
  v_div_a uuid := gen_random_uuid();
  v_div_b uuid := gen_random_uuid();
  v_div_c uuid := gen_random_uuid();
  v_team  uuid := gen_random_uuid();
  v_pid   uuid;
  v_p     uuid[] := ARRAY[]::uuid[];
  v_n     integer;
  v_got   numeric;
  v_err   text;
  i       integer;

BEGIN
  -- Admin caller: the auth.users trigger links the user to the player by email.
  INSERT INTO public.players (id, name, email, index) VALUES (v_admin_player, 'Test Admin', 'nn-admin@test.local', 10);
  INSERT INTO auth.users (id, email) VALUES (v_admin_user, 'nn-admin@test.local');
  INSERT INTO public.player_auth_mappings (player_id, auth_user_id, email)
    SELECT v_admin_player, v_admin_user, 'nn-admin@test.local'
     WHERE NOT EXISTS (SELECT 1 FROM public.player_auth_mappings WHERE auth_user_id = v_admin_user);
  INSERT INTO public.admins (player_id) VALUES (v_admin_player);

  INSERT INTO public.seasons (id, name, start_date, end_date, is_active, scoring_version)
  VALUES (v_season, 'NN Test', '2030-04-01', '2030-08-01', false, 'nine_and_nine'),
         (v_classic, 'Classic Test', '2030-04-01', '2030-08-01', false, 'classic');

  INSERT INTO public.season_divisions (id, season_id, division_number)
  VALUES (v_div_a, v_season, 1), (v_div_b, v_season, 2), (v_div_c, v_season, 3);

  -- 26 players: A = p1..p18, B = p19..p23, C = p24..p26.
  FOR i IN 1..26 LOOP
    v_pid := gen_random_uuid();
    v_p := v_p || v_pid;
    INSERT INTO public.players (id, name, email, index) VALUES (v_pid, 'P' || i, 'nn-p' || i || '@test.local', 10);
  END LOOP;

  -- Division A: 14 played with nets 30..43, then 4 forfeits (example 5).
  -- p1 played p2 (match points from the scoring flow), p3 is solo,
  -- p4's opponent p15 forfeited.
  FOR i IN 1..18 LOOP
    INSERT INTO public.player_round_entries
      (season_id, week_number, player_id, division_id, status, net_score, gross_score, opponent_id, match_points)
    VALUES (
      v_season, 1, v_p[i], v_div_a,
      CASE WHEN i >= 15 THEN 'forfeit' WHEN i = 3 THEN 'solo' ELSE 'played' END,
      CASE WHEN i >= 15 THEN NULL ELSE 29 + i END,
      CASE WHEN i >= 15 THEN NULL ELSE 39 + i END,
      CASE WHEN i = 1 THEN v_p[2] WHEN i = 2 THEN v_p[1] WHEN i = 4 THEN v_p[15] WHEN i = 15 THEN v_p[4] ELSE NULL END,
      CASE WHEN i = 1 THEN 6.5 WHEN i = 2 THEN 2.5 WHEN i IN (3, 4) OR i >= 15 THEN NULL ELSE 4 END
    );
  END LOOP;

  -- Division B: nets 30,30,30,31,32 (example 1). Division C: 30,30,31 (example 2).
  FOR i IN 19..23 LOOP
    INSERT INTO public.player_round_entries (season_id, week_number, player_id, division_id, status, net_score, match_points)
    VALUES (v_season, 1, v_p[i], v_div_b, 'played', (ARRAY[30,30,30,31,32])[i - 18], 4);
  END LOOP;
  FOR i IN 24..26 LOOP
    INSERT INTO public.player_round_entries (season_id, week_number, player_id, division_id, status, net_score, match_points)
    VALUES (v_season, 1, v_p[i], v_div_c, 'played', (ARRAY[30,30,31])[i - 23], 4);
  END LOOP;

  -- Team of p1..p6 for the best-4 view.
  INSERT INTO public.teams (id, name, season_id) VALUES (v_team, 'NN Team', v_season);
  FOR i IN 1..6 LOOP
    INSERT INTO public.team_players (team_id, player_id, position) VALUES (v_team, v_p[i], i);
  END LOOP;

  -- Non-admin caller is refused.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  BEGIN
    PERFORM public.finalize_nine_and_nine_week(v_season, 1);
    RAISE EXCEPTION 'FAIL: non-admin was allowed to finalize';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_admin_user::text, true);

  -- Classic seasons are refused.
  BEGIN
    PERFORM public.finalize_nine_and_nine_week(v_classic, 1);
    RAISE EXCEPTION 'FAIL: classic season was finalized';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  v_n := public.finalize_nine_and_nine_week(v_season, 1);
  IF v_n <> 26 THEN RAISE EXCEPTION 'FAIL: finalized % entries, expected 26', v_n; END IF;

  -- Example 5: 14th of 14 played earns 2.5; forfeits 0; division A pays 80.5.
  SELECT division_points INTO v_got FROM public.player_round_entries WHERE player_id = v_p[14];
  IF v_got <> 2.5 THEN RAISE EXCEPTION 'FAIL: 14th place got %, expected 2.5', v_got; END IF;
  SELECT sum(division_points) INTO v_got FROM public.player_round_entries WHERE division_id = v_div_a;
  IF v_got <> 80.5 THEN RAISE EXCEPTION 'FAIL: division A paid %, expected 80.5', v_got; END IF;
  SELECT division_points INTO v_got FROM public.player_round_entries WHERE player_id = v_p[18];
  IF v_got <> 0 THEN RAISE EXCEPTION 'FAIL: forfeit got % division points', v_got; END IF;

  -- Example 1: three tied for first get 8.5; 4th gets 7.5.
  SELECT division_points INTO v_got FROM public.player_round_entries WHERE player_id = v_p[19];
  IF v_got <> 8.5 THEN RAISE EXCEPTION 'FAIL: three-way tie got %, expected 8.5', v_got; END IF;
  SELECT division_points INTO v_got FROM public.player_round_entries WHERE player_id = v_p[22];
  IF v_got <> 7.5 THEN RAISE EXCEPTION 'FAIL: 4th after tie got %, expected 7.5', v_got; END IF;

  -- Example 2: two tied for first get 8.75; 3rd gets 8.
  SELECT division_points INTO v_got FROM public.player_round_entries WHERE player_id = v_p[24];
  IF v_got <> 8.75 THEN RAISE EXCEPTION 'FAIL: two-way tie got %, expected 8.75', v_got; END IF;
  SELECT division_points INTO v_got FROM public.player_round_entries WHERE player_id = v_p[26];
  IF v_got <> 8 THEN RAISE EXCEPTION 'FAIL: 3rd after tie got %, expected 8', v_got; END IF;

  -- Game 1: kept from scoring flow, solo 5, opponent forfeit 5, own forfeit 0.
  SELECT match_points INTO v_got FROM public.player_round_entries WHERE player_id = v_p[1];
  IF v_got <> 6.5 THEN RAISE EXCEPTION 'FAIL: scored match points changed to %', v_got; END IF;
  SELECT match_points INTO v_got FROM public.player_round_entries WHERE player_id = v_p[3];
  IF v_got <> 5 THEN RAISE EXCEPTION 'FAIL: solo got %, expected 5', v_got; END IF;
  SELECT match_points INTO v_got FROM public.player_round_entries WHERE player_id = v_p[4];
  IF v_got <> 5 THEN RAISE EXCEPTION 'FAIL: opponent forfeit got %, expected 5', v_got; END IF;
  SELECT match_points INTO v_got FROM public.player_round_entries WHERE player_id = v_p[15];
  IF v_got <> 0 THEN RAISE EXCEPTION 'FAIL: forfeit got % match points', v_got; END IF;

  -- Weekly score = Game 1 + Game 2 (p1: 6.5 + 9).
  SELECT weekly_score INTO v_got FROM public.player_round_entries WHERE player_id = v_p[1];
  IF v_got <> 15.5 THEN RAISE EXCEPTION 'FAIL: weekly score %, expected 15.5', v_got; END IF;

  -- Team best 4 of p1..p6: weekly 15.5, 11, 13, 12.5, 11, 10.5 -> 15.5+13+12.5+11 = 52.
  SELECT team_total INTO v_got FROM public.nine_and_nine_team_week_totals WHERE team_id = v_team AND week_number = 1;
  IF v_got <> 52 THEN RAISE EXCEPTION 'FAIL: team total %, expected 52', v_got; END IF;

  -- Running it again gives the same results.
  PERFORM public.finalize_nine_and_nine_week(v_season, 1);
  SELECT sum(weekly_score) INTO v_got FROM public.player_round_entries WHERE season_id = v_season;
  IF v_got IS DISTINCT FROM (SELECT sum(match_points + division_points) FROM public.player_round_entries WHERE season_id = v_season) THEN
    RAISE EXCEPTION 'FAIL: rerun changed weekly scores';
  END IF;

  -- A played entry with no net score blocks the week.
  INSERT INTO public.player_round_entries (season_id, week_number, player_id, division_id, status, match_points)
  VALUES (v_season, 2, v_p[1], v_div_a, 'played', 3);
  BEGIN
    PERFORM public.finalize_nine_and_nine_week(v_season, 2);
    RAISE EXCEPTION 'FAIL: week with a missing net score was finalized';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  RAISE NOTICE 'nine_and_nine_finalize: all checks passed';
END $$;

ROLLBACK;
