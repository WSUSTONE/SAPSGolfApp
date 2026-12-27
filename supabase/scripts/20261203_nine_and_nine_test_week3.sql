-- 2027 "9 and 9" TEST season, week 3 (2026-12-21): edge cases for sync/finalize.
-- Adds two completed matches to the TEST teams created by
-- 20261202_nine_and_nine_test_data.sql (removed by its cleanup script).
--
--   Eagles v Bogeys: Bogeys 4, 5, 6 absent -> Bogeys has only 3 rounds, so its
--     best-4 team total includes a 0; Eagles 4, 5, 6 are solo (5 points each).
--   Birdies v Aces:  Aces 5 absent -> division 5 has two forfeits (Bogeys 5 and
--     Aces 5), whose places are not paid out.
--   Division 1: Eagles 1 and Aces 1 post the same worst net -> a tie for last.
--
-- Completed through update_player_match_totals as the admin, like week 1.
-- After running: Admin -> Weekly Results -> 2027 -> Week 3 -> Sync, then Finalize.

BEGIN;

DO $$
DECLARE
  v_season uuid;
  v_course uuid := '938abb24-8b03-4104-956f-47f5958d4ecf';  -- Heron Lakes - Great Blue (2026)
  v_tee    uuid := 'b98bc871-2617-4f45-82ba-19ac3442326c';  -- BURGUNDY
  -- Admin login the matches are completed as: production's original admin, or
  -- on another environment (SAPS - INT) the first admin with a login.
  v_admin   uuid := COALESCE(
    (SELECT auth_user_id FROM public.player_auth_mappings WHERE auth_user_id = '11da65b4-c968-4aca-9f03-612a00956c51'),
    (SELECT pam.auth_user_id FROM public.admins a
       JOIN public.player_auth_mappings pam ON pam.player_id = a.player_id
      ORDER BY a.created_at LIMIT 1));
  v_hcp    integer[] := ARRAY[3, 5, 7, 9, 11, 13];
  v_home   text; v_away text;
  v_match  uuid; v_pm uuid;
  v_home_team uuid; v_away_team uuid;
  v_p_absent boolean; v_o_absent boolean;
  v_p integer[]; v_o integer[];
  v_pg integer; v_og integer;
  v_pp numeric; v_op numeric;
  v_res jsonb;
  m integer; p integer; h integer;
BEGIN
  SELECT id INTO v_season FROM public.seasons WHERE name = 'SAPS 2027 Regular Season';
  IF NOT EXISTS (SELECT 1 FROM public.teams WHERE season_id = v_season AND name = 'TEST Eagles') THEN
    RAISE EXCEPTION 'TEST teams not found; run 20261202_nine_and_nine_test_data.sql first';
  END IF;
  IF EXISTS (SELECT 1 FROM public.matches WHERE season_id = v_season AND week_number = 3) THEN
    RAISE EXCEPTION 'Week 3 already has matches in the 2027 season';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  FOR m IN 1..2 LOOP
    v_home := CASE m WHEN 1 THEN 'TEST Eagles' ELSE 'TEST Birdies' END;
    v_away := CASE m WHEN 1 THEN 'TEST Bogeys' ELSE 'TEST Aces' END;
    SELECT id INTO v_home_team FROM public.teams WHERE season_id = v_season AND name = v_home;
    SELECT id INTO v_away_team FROM public.teams WHERE season_id = v_season AND name = v_away;

    v_match := gen_random_uuid();
    INSERT INTO public.matches (id, date, season_id, week_number, course_id, status, home_team_id, away_team_id)
    VALUES (v_match, DATE '2026-12-21', v_season, 3, v_course, 'scheduled', v_home_team, v_away_team);

    FOR p IN 1..6 LOOP
      v_pm := gen_random_uuid();
      INSERT INTO public.player_matches (id, match_id, player_id, opponent_id, position, nine_played,
          player_tee_id, opponent_tee_id, player_handicap, opponent_handicap)
      SELECT v_pm, v_match, hp.player_id, ap.player_id, p, 'front', v_tee, v_tee, v_hcp[p], v_hcp[p]
        FROM public.team_players hp, public.team_players ap
       WHERE hp.team_id = v_home_team AND hp.position = p
         AND ap.team_id = v_away_team AND ap.position = p;

      v_p_absent := false;
      v_o_absent := (m = 1 AND p >= 4) OR (m = 2 AND p = 5);

      -- Cards: a base pattern; division 1 puts Eagles 1 and Aces 1 on the same
      -- worst card (47) and their opponents lower.
      v_p := ARRAY[]::integer[]; v_o := ARRAY[]::integer[];
      FOR h IN 1..9 LOOP
        IF p = 1 THEN
          v_p := v_p || CASE WHEN m = 1 THEN 5 + (h % 3 = 0)::int ELSE 4 + (h % 4 = 0)::int END;  -- Eagles1 48 / Birdies1 38
          v_o := v_o || CASE WHEN m = 1 THEN 4 + (h % 3 = 1)::int ELSE 5 + (h % 3 = 0)::int END;  -- Bogeys1 39 / Aces1 48
        ELSE
          v_p := v_p || (4 + ((h + p + m) % 3) + (h <= (p + m) % 4)::int);
          v_o := v_o || (4 + ((h + 2 * p + m) % 3) + (h <= (2 * p + m) % 5)::int);
        END IF;
      END LOOP;
      IF v_o_absent THEN v_o := array_fill(0, ARRAY[9]); END IF;

      INSERT INTO public.scores (id, match_id,
          p_hole1, p_hole2, p_hole3, p_hole4, p_hole5, p_hole6, p_hole7, p_hole8, p_hole9,
          o_hole1, o_hole2, o_hole3, o_hole4, o_hole5, o_hole6, o_hole7, o_hole8, o_hole9)
      VALUES (v_pm, v_match, v_p[1], v_p[2], v_p[3], v_p[4], v_p[5], v_p[6], v_p[7], v_p[8], v_p[9],
              v_o[1], v_o[2], v_o[3], v_o[4], v_o[5], v_o[6], v_o[7], v_o[8], v_o[9]);

      v_pg := (SELECT sum(x) FROM unnest(v_p) x);
      v_og := (SELECT sum(x) FROM unnest(v_o) x);

      -- Classic points as the apps send them (equal handicaps: holes follow gross).
      v_pp := 0; v_op := 0;
      IF NOT v_o_absent THEN
        FOR h IN 1..9 LOOP
          IF v_p[h] < v_o[h] THEN v_pp := v_pp + 1;
          ELSIF v_p[h] > v_o[h] THEN v_op := v_op + 1;
          ELSE v_pp := v_pp + 0.5; v_op := v_op + 0.5; END IF;
        END LOOP;
        IF v_pg < v_og THEN v_pp := v_pp + 3;
        ELSIF v_pg > v_og THEN v_op := v_op + 3;
        ELSE v_pp := v_pp + 1.5; v_op := v_op + 1.5; END IF;
      END IF;

      v_res := public.update_player_match_totals(
        v_pm, v_pg, v_pg - v_hcp[p],
        v_og, GREATEST(v_og - v_hcp[p], 0) * (v_og > 0)::int,
        v_pp, v_op, v_p_absent, v_o_absent);
      IF NOT COALESCE((v_res->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'Completing % position % failed: %', v_home, p, v_res;
      END IF;
    END LOOP;
  END LOOP;

  RAISE NOTICE 'Week 3 created and completed';
END $$;

SELECT t.name AS home_team, pm.position, ph.name AS player, pm.gross_score, pm.net_score, pm.points,
       po.name AS opponent, pm.opponent_gross_score, pm.opponent_net_score, pm.opponent_points, pm.opponent_absent
  FROM public.player_matches pm
  JOIN public.matches m ON m.id = pm.match_id
  JOIN public.seasons s ON s.id = m.season_id AND s.name = 'SAPS 2027 Regular Season'
  JOIN public.teams t ON t.id = m.home_team_id
  JOIN public.players ph ON ph.id = pm.player_id
  JOIN public.players po ON po.id = pm.opponent_id
 WHERE m.week_number = 3
 ORDER BY t.name, pm.position;

COMMIT;
