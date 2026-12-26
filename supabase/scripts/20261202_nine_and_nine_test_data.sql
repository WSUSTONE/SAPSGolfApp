-- 2027 "9 and 9" test data in the active SAPS 2027 season, for testing web
-- (Weekly Results: sync / finalize) and mobile (scoring, dashboard card).
-- Remove with 20261202_nine_and_nine_test_data_cleanup.sql before the April
-- cutover (#182).
--
-- Uses stand-in "TEST" players only: completing a match updates the players'
-- handicap index, so real members are never put in test matches.
--
-- Week 1 (2026-11-30): completed through update_player_match_totals as the
--   admin, so the 9 and 9 point rules run exactly as in the apps.
--   Match A covers: three normal results, opponent absent (solo), player
--   absent (forfeit), both absent. Match B: six normal results, one tied net.
-- Week 2 (2026-12-14): scheduled, to play on mobile (admin impersonation).
--
-- Re-running is refused if TEST teams already exist.

BEGIN;

DO $$
DECLARE
  v_season  uuid;
  v_course  uuid := '938abb24-8b03-4104-956f-47f5958d4ecf';  -- Heron Lakes - Great Blue (2026)
  v_tee     uuid := 'b98bc871-2617-4f45-82ba-19ac3442326c';  -- BURGUNDY, as played in 2026
  -- Admin login the matches are completed as: production's original admin, or
  -- on another environment (SAPS - INT) the first admin with a login.
  v_admin   uuid := COALESCE(
    (SELECT auth_user_id FROM public.player_auth_mappings WHERE auth_user_id = '11da65b4-c968-4aca-9f03-612a00956c51'),
    (SELECT pam.auth_user_id FROM public.admins a
       JOIN public.player_auth_mappings pam ON pam.player_id = a.player_id
      ORDER BY a.created_at LIMIT 1));
  v_team    uuid[] := ARRAY[]::uuid[];
  v_names   text[] := ARRAY['TEST Eagles', 'TEST Birdies', 'TEST Aces', 'TEST Bogeys'];
  v_players uuid[] := ARRAY[]::uuid[];   -- 24: team t position p at (t-1)*6 + p
  v_match   uuid;
  v_pm      uuid;
  v_pid     uuid;
  v_week    integer;
  v_pair    integer;
  t integer; p integer; h integer;
  -- Per position: equal handicaps for both sides, so hole results follow gross.
  v_hcp     integer[] := ARRAY[3, 5, 7, 9, 11, 13];
  v_p_holes integer[];
  v_o_holes integer[];
  v_p_gross integer; v_o_gross integer;
  v_p_pts numeric; v_o_pts numeric;
  v_p_absent boolean; v_o_absent boolean;
  v_res jsonb;
BEGIN
  SELECT id INTO v_season FROM public.seasons WHERE name = 'SAPS 2027 Regular Season';
  IF v_season IS NULL THEN RAISE EXCEPTION 'SAPS 2027 Regular Season not found'; END IF;
  IF EXISTS (SELECT 1 FROM public.teams WHERE season_id = v_season AND name LIKE 'TEST %') THEN
    RAISE EXCEPTION 'TEST teams already exist in the 2027 season; run the cleanup script first';
  END IF;

  UPDATE public.seasons SET scoring_version = 'nine_and_nine' WHERE id = v_season;

  -- Players and teams.
  FOR t IN 1..4 LOOP
    v_team := v_team || gen_random_uuid();
    INSERT INTO public.teams (id, name, season_id) VALUES (v_team[t], v_names[t], v_season);
    FOR p IN 1..6 LOOP
      v_pid := gen_random_uuid();
      v_players := v_players || v_pid;
      INSERT INTO public.players (id, name, email, index)
      VALUES (v_pid,
              format('TEST %s %s', split_part(v_names[t], ' ', 2), p),
              format('nn-test-%s-%s@saps.invalid', t, p),
              round(v_hcp[p] / 0.89 * 2, 1));
      INSERT INTO public.team_players (team_id, player_id, position) VALUES (v_team[t], v_pid, p);
    END LOOP;
  END LOOP;

  -- Matches: week 1 Eagles v Birdies (A), Aces v Bogeys (B);
  --          week 2 Eagles v Aces, Birdies v Bogeys.
  FOR v_week IN 1..2 LOOP
    FOR v_pair IN 1..2 LOOP
      v_match := gen_random_uuid();
      INSERT INTO public.matches (id, date, season_id, week_number, course_id, status, home_team_id, away_team_id)
      VALUES (v_match,
              CASE v_week WHEN 1 THEN DATE '2026-11-30' ELSE DATE '2026-12-14' END,
              v_season, v_week, v_course, 'scheduled',
              v_team[CASE WHEN v_week = 1 THEN 2 * v_pair - 1 ELSE v_pair END],
              v_team[CASE WHEN v_week = 1 THEN 2 * v_pair     ELSE v_pair + 2 END]);

      FOR p IN 1..6 LOOP
        v_pm := gen_random_uuid();
        INSERT INTO public.player_matches (id, match_id, player_id, opponent_id, position, nine_played,
            player_tee_id, opponent_tee_id, player_handicap, opponent_handicap)
        SELECT v_pm, v_match,
               v_players[(home_team_idx - 1) * 6 + p],
               v_players[(away_team_idx - 1) * 6 + p],
               p, 'front', v_tee, v_tee, v_hcp[p], v_hcp[p]
          FROM (SELECT CASE WHEN v_week = 1 THEN 2 * v_pair - 1 ELSE v_pair END AS home_team_idx,
                       CASE WHEN v_week = 1 THEN 2 * v_pair     ELSE v_pair + 2 END AS away_team_idx) x;
      END LOOP;
    END LOOP;
  END LOOP;

  -- Complete week 1 as the admin.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  FOR v_pm, v_match, v_pair, p IN
    SELECT pm.id, m.id, CASE WHEN m.home_team_id = v_team[1] THEN 1 ELSE 2 END, pm.position
      FROM public.player_matches pm JOIN public.matches m ON m.id = pm.match_id
     WHERE m.season_id = v_season AND m.week_number = 1
     ORDER BY 3, 4
  LOOP
    v_p_absent := v_pair = 1 AND p IN (5, 6);
    v_o_absent := v_pair = 1 AND p IN (4, 6);

    -- Hole scores: a fixed pattern shifted per position; match B position 2 ties.
    v_p_holes := ARRAY[]::integer[];
    v_o_holes := ARRAY[]::integer[];
    FOR h IN 1..9 LOOP
      -- Extra strokes on the first few holes vary the totals by player.
      v_p_holes := v_p_holes || (4 + ((h + p) % 3) + (h <= (p + v_pair) % 4)::int);
      v_o_holes := v_o_holes || CASE
        WHEN v_pair = 2 AND p = 2 THEN 4 + ((h + p) % 3) + (h <= (p + v_pair) % 4)::int   -- identical card: tied net
        ELSE 4 + ((h + 2 * p + v_pair) % 3) + (h <= (2 * p + v_pair) % 5)::int END;
    END LOOP;
    IF v_p_absent THEN v_p_holes := array_fill(0, ARRAY[9]); END IF;
    IF v_o_absent THEN v_o_holes := array_fill(0, ARRAY[9]); END IF;

    INSERT INTO public.scores (id, match_id,
        p_hole1, p_hole2, p_hole3, p_hole4, p_hole5, p_hole6, p_hole7, p_hole8, p_hole9,
        o_hole1, o_hole2, o_hole3, o_hole4, o_hole5, o_hole6, o_hole7, o_hole8, o_hole9)
    VALUES (v_pm, v_match,
        v_p_holes[1], v_p_holes[2], v_p_holes[3], v_p_holes[4], v_p_holes[5], v_p_holes[6], v_p_holes[7], v_p_holes[8], v_p_holes[9],
        v_o_holes[1], v_o_holes[2], v_o_holes[3], v_o_holes[4], v_o_holes[5], v_o_holes[6], v_o_holes[7], v_o_holes[8], v_o_holes[9]);

    v_p_gross := (SELECT sum(x) FROM unnest(v_p_holes) x);
    v_o_gross := (SELECT sum(x) FROM unnest(v_o_holes) x);

    -- Classic points as the apps send them: equal handicaps, so each hole
    -- goes to the lower gross (0.5 each on a halve), plus 3 for low net
    -- (1.5 each on a tie). The database strips the bonus for 9 and 9.
    v_p_pts := 0; v_o_pts := 0;
    IF NOT v_p_absent AND NOT v_o_absent THEN
      FOR h IN 1..9 LOOP
        IF v_p_holes[h] < v_o_holes[h] THEN v_p_pts := v_p_pts + 1;
        ELSIF v_p_holes[h] > v_o_holes[h] THEN v_o_pts := v_o_pts + 1;
        ELSE v_p_pts := v_p_pts + 0.5; v_o_pts := v_o_pts + 0.5;
        END IF;
      END LOOP;
      IF v_p_gross < v_o_gross THEN v_p_pts := v_p_pts + 3;
      ELSIF v_p_gross > v_o_gross THEN v_o_pts := v_o_pts + 3;
      ELSE v_p_pts := v_p_pts + 1.5; v_o_pts := v_o_pts + 1.5;
      END IF;
    END IF;

    v_res := public.update_player_match_totals(
      v_pm, v_p_gross, GREATEST(v_p_gross - v_hcp[p], 0) * (v_p_gross > 0)::int,
      v_o_gross, GREATEST(v_o_gross - v_hcp[p], 0) * (v_o_gross > 0)::int,
      v_p_pts, v_o_pts, v_p_absent, v_o_absent);
    IF NOT COALESCE((v_res->>'success')::boolean, false) THEN
      RAISE EXCEPTION 'Completing position % of match % failed: %', p, v_pair, v_res;
    END IF;
  END LOOP;

  RAISE NOTICE 'Created 4 TEST teams, 24 TEST players, week 1 completed, week 2 scheduled';
END $$;

-- What was written for week 1.
SELECT t.name AS home_team, pm.position, ph.name AS player, pm.gross_score, pm.net_score, pm.points,
       po.name AS opponent, pm.opponent_gross_score, pm.opponent_net_score, pm.opponent_points,
       pm.player_absent, pm.opponent_absent, pm.status
  FROM public.player_matches pm
  JOIN public.matches m ON m.id = pm.match_id
  JOIN public.seasons s ON s.id = m.season_id AND s.name = 'SAPS 2027 Regular Season'
  JOIN public.teams t ON t.id = m.home_team_id
  JOIN public.players ph ON ph.id = pm.player_id
  JOIN public.players po ON po.id = pm.opponent_id
 WHERE m.week_number = 1
 ORDER BY t.name, pm.position;

COMMIT;
