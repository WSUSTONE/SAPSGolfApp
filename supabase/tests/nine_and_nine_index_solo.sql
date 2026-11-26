-- Checks that solo rounds count toward the match index only in seasons with
-- handicap_count_solo_rounds on (get_player_last_20_gross and its as-of version). Rolled back.
BEGIN;

-- Fixture rows only; the index/statistics triggers aren't under test.
SET LOCAL session_replication_role = replica;

DO $$
DECLARE
  v_course  uuid := gen_random_uuid();
  v_classic uuid := gen_random_uuid();
  v_nine    uuid := gen_random_uuid();
  v_a uuid := gen_random_uuid();
  v_b uuid := gen_random_uuid();
  v_m_classic uuid := gen_random_uuid();
  v_m_nine    uuid := gen_random_uuid();
  v_pm_classic_player uuid := gen_random_uuid();
  v_pm_classic_opp    uuid := gen_random_uuid();
  v_pm_nine_player    uuid := gen_random_uuid();
  v_pm_nine_opp       uuid := gen_random_uuid();
  v_ids uuid[];
BEGIN
  INSERT INTO public.courses (id, name) VALUES (v_course, 'Index Test Course');
  INSERT INTO public.players (id, name, email, index) VALUES
    (v_a, 'Solo A', 'idx-a@test.local', 10),
    (v_b, 'Solo B', 'idx-b@test.local', 10);
  -- v_classic leaves the setting at its default (off).
  INSERT INTO public.seasons (id, name, start_date, end_date, is_active, scoring_version) VALUES
    (v_classic, 'Idx Classic', '2031-04-01', '2031-08-01', false, 'classic');
  INSERT INTO public.seasons (id, name, start_date, end_date, is_active, scoring_version, handicap_count_solo_rounds) VALUES
    (v_nine,    'Idx Nine',    '2032-04-01', '2032-08-01', false, 'nine_and_nine', true);
  INSERT INTO public.matches (id, date, season_id, week_number, course_id, status) VALUES
    (v_m_classic, '2031-05-01', v_classic, 1, v_course, 'completed'),
    (v_m_nine,    '2032-05-01', v_nine,    1, v_course, 'completed');

  -- A is listed as player and played; B (opponent) was absent.
  INSERT INTO public.player_matches (id, match_id, player_id, opponent_id, nine_played, gross_score, player_absent, opponent_absent) VALUES
    (v_pm_classic_player, v_m_classic, v_a, v_b, 'front', 42, false, true),
    (v_pm_nine_player,    v_m_nine,    v_a, v_b, 'front', 41, false, true);
  -- A is listed as opponent and played; B (player) was absent.
  INSERT INTO public.player_matches (id, match_id, player_id, opponent_id, nine_played, opponent_gross_score, player_absent, opponent_absent) VALUES
    (v_pm_classic_opp, v_m_classic, v_b, v_a, 'back', 43, true, false),
    (v_pm_nine_opp,    v_m_nine,    v_b, v_a, 'back', 40, true, false);

  SELECT array_agg(match_id) INTO v_ids FROM public.get_player_last_20_gross(v_a);
  IF NOT (v_pm_nine_player = ANY (v_ids)) THEN RAISE EXCEPTION 'FAIL: solo round in a solo-counting season (player side) not counted'; END IF;
  IF NOT (v_pm_nine_opp = ANY (v_ids)) THEN RAISE EXCEPTION 'FAIL: solo round in a solo-counting season (opponent side) not counted'; END IF;
  IF v_pm_classic_player = ANY (v_ids) THEN RAISE EXCEPTION 'FAIL: setting off, but round with absent opponent was counted'; END IF;
  IF v_pm_classic_opp = ANY (v_ids) THEN RAISE EXCEPTION 'FAIL: setting off, but round with absent player was counted'; END IF;

  -- The absent player never gets a round.
  SELECT array_agg(match_id) INTO v_ids FROM public.get_player_last_20_gross(v_b);
  IF v_ids IS NOT NULL THEN RAISE EXCEPTION 'FAIL: absent player got % rounds', array_length(v_ids, 1); END IF;

  -- As-of version: same rule, and respects the date.
  SELECT array_agg(match_id) INTO v_ids FROM public.get_player_last_20_gross_as_of(v_a, '2032-12-31');
  IF NOT (v_pm_nine_player = ANY (v_ids)) OR v_pm_classic_player = ANY (v_ids) THEN
    RAISE EXCEPTION 'FAIL: as-of version does not match the season rule';
  END IF;
  SELECT array_agg(match_id) INTO v_ids FROM public.get_player_last_20_gross_as_of(v_a, '2032-01-01');
  IF v_ids IS NOT NULL THEN RAISE EXCEPTION 'FAIL: as-of version counted a round after the date'; END IF;

  RAISE NOTICE 'nine_and_nine_index_solo: all checks passed';
END $$;

ROLLBACK;
