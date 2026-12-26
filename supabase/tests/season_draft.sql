-- Season draft: scheduling, permissions, turn order, undo, completion, cancel and
-- Defending Champions mode, full and with an open position
-- (20261204205410_season_draft_fixes, 20261204230326_draft_champion_open_slots). Rolled back.
-- Captains log in with an auth id that differs from their player id, as most
-- real accounts do.
BEGIN;

-- Sign in as a player (NULL = signed out).
CREATE FUNCTION pg_temp.sign_in(p_player uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_auth uuid;
BEGIN
  SELECT auth_user_id INTO v_auth FROM public.player_auth_mappings WHERE player_id = p_player LIMIT 1;
  PERFORM set_config('request.jwt.claims',
    CASE WHEN v_auth IS NULL THEN '' ELSE json_build_object('sub', v_auth, 'role', 'authenticated')::text END, true);
  PERFORM set_config('request.jwt.claim.sub', COALESCE(v_auth::text, ''), true);
END $$;

-- A player with a login whose auth id differs from the player id.
CREATE FUNCTION pg_temp.member(p_name text, p_index numeric) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_player uuid := gen_random_uuid(); v_auth uuid := gen_random_uuid(); v_email text;
BEGIN
  v_email := lower(replace(p_name, ' ', '-')) || '@draft-test.local';
  INSERT INTO public.players (id, name, email, index, is_active) VALUES (v_player, p_name, v_email, p_index, true);
  INSERT INTO auth.users (id, email) VALUES (v_auth, v_email);
  INSERT INTO public.player_auth_mappings (player_id, auth_user_id, email)
    SELECT v_player, v_auth, v_email
     WHERE NOT EXISTS (SELECT 1 FROM public.player_auth_mappings WHERE auth_user_id = v_auth);
  RETURN v_player;
END $$;

-- Some available player in a position the team on the clock still needs.
CREATE FUNCTION pg_temp.next_player(p_draft uuid) RETURNS uuid LANGUAGE sql AS $$
  SELECT dp.player_id FROM public.draft_picks dp
   WHERE dp.draft_id = p_draft AND dp.team_id IS NULL AND dp.position_bucket > 1
     AND dp.position_bucket NOT IN (
       SELECT position_bucket FROM public.draft_picks
        WHERE draft_id = p_draft AND team_id = public.draft_current_team(p_draft))
   ORDER BY dp.position_bucket, dp.player_id LIMIT 1
$$;

CREATE FUNCTION pg_temp.ok(p_res json, p_what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT COALESCE((p_res->>'success')::boolean, false) THEN
    RAISE EXCEPTION 'FAIL: % -> %', p_what, p_res;
  END IF;
END $$;

CREATE FUNCTION pg_temp.refused(p_res json, p_what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF COALESCE((p_res->>'success')::boolean, false) THEN
    RAISE EXCEPTION 'FAIL: % was allowed -> %', p_what, p_res;
  END IF;
END $$;

DO $$
DECLARE
  v_season   uuid := gen_random_uuid();
  v_season2  uuid := gen_random_uuid();
  v_season3  uuid := gen_random_uuid();
  v_season4  uuid := gen_random_uuid();
  v_admin    uuid;
  v_member   uuid;
  v_p        uuid[] := ARRAY[]::uuid[];
  v_champs   uuid[] := ARRAY[]::uuid[];
  v_draft    uuid;
  v_order    uuid[];
  v_cap      uuid[];
  v_team     uuid;
  v_player   uuid;
  v_res      json;
  v_d        public.drafts;
  v_n        integer;
  i          integer;
BEGIN
  UPDATE public.players SET is_active = false;

  v_admin := pg_temp.member('Draft Admin', 30);
  UPDATE public.players SET is_active = false WHERE id = v_admin;
  INSERT INTO public.admins (player_id) VALUES (v_admin);

  -- 18 active players, index 1..18: three teams of six.
  FOR i IN 1..18 LOOP
    v_p := v_p || pg_temp.member('Draft Player ' || i, i);
  END LOOP;
  v_member := v_p[10];

  INSERT INTO public.seasons (id, name, start_date, end_date, is_active) VALUES
    (v_season,  'Draft Test',  '2031-04-01', '2031-08-01', false),
    (v_season2, 'Draft Test 2', '2032-04-01', '2032-08-01', false),
    (v_season3, 'Draft Test 3', '2033-04-01', '2033-08-01', false),
    (v_season4, 'Draft Test 4', '2035-04-01', '2035-08-01', false);

  -- Scheduling is admin only.
  PERFORM pg_temp.sign_in(v_member);
  PERFORM pg_temp.refused(public.schedule_draft(v_season, 3, now()), 'member scheduling a draft');
  IF EXISTS (SELECT 1 FROM public.teams WHERE season_id = v_season) THEN
    RAISE EXCEPTION 'FAIL: refused schedule left teams behind';
  END IF;

  PERFORM pg_temp.sign_in(v_admin);
  v_res := public.schedule_draft(v_season, 3, now());
  PERFORM pg_temp.ok(v_res, 'admin scheduling');
  v_draft := (v_res->>'draft_id')::uuid;

  SELECT count(*), count(DISTINCT created_at) INTO v_n, i FROM public.teams WHERE season_id = v_season;
  IF v_n <> 3 OR i <> 3 THEN RAISE EXCEPTION 'FAIL: % teams with % distinct created_at', v_n, i; END IF;
  SELECT count(*) INTO v_n FROM public.team_players tp JOIN public.teams t ON t.id = tp.team_id
   WHERE t.season_id = v_season AND tp.position = 1 AND tp.player_id = ANY (v_p[1:3]);
  IF v_n <> 3 THEN RAISE EXCEPTION 'FAIL: captains on rosters: %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.draft_picks WHERE draft_id = v_draft AND team_id IS NULL;
  IF v_n <> 15 THEN RAISE EXCEPTION 'FAIL: pool has %, expected 15', v_n; END IF;
  -- The boards list pool rows with picked_at NULL.
  SELECT count(*) INTO v_n FROM public.draft_picks WHERE draft_id = v_draft AND team_id IS NULL AND picked_at IS NULL;
  IF v_n <> 15 THEN RAISE EXCEPTION 'FAIL: % pool players look unpicked to the boards, expected 15', v_n; END IF;
  IF (SELECT array_agg(position_bucket ORDER BY player_id) FROM public.draft_picks
       WHERE draft_id = v_draft AND player_id IN (v_p[4], v_p[7], v_p[10], v_p[13], v_p[16]))
     IS NULL THEN RAISE EXCEPTION 'FAIL: pool missing players'; END IF;
  SELECT position_bucket INTO i FROM public.draft_picks WHERE draft_id = v_draft AND player_id = v_p[18];
  IF i <> 6 THEN RAISE EXCEPTION 'FAIL: highest index in position %, expected 6', i; END IF;

  -- A second schedule for the same season is refused and leaves nothing behind.
  PERFORM pg_temp.refused(public.schedule_draft(v_season, 3, now()), 'scheduling twice');
  SELECT count(*) INTO v_n FROM public.teams WHERE season_id = v_season;
  IF v_n <> 3 THEN RAISE EXCEPTION 'FAIL: second schedule left % teams', v_n; END IF;

  -- Shuffle and start are admin only.
  PERFORM pg_temp.sign_in(v_member);
  PERFORM pg_temp.refused(public.randomize_team_order(v_season), 'member shuffling');
  PERFORM pg_temp.refused(public.initialize_draft(v_season, 3), 'member starting');
  PERFORM pg_temp.refused(public.set_active_players(ARRAY[v_member]), 'member setting active players');
  PERFORM pg_temp.sign_in(v_admin);
  PERFORM pg_temp.ok(public.randomize_team_order(v_season), 'admin shuffling');
  PERFORM pg_temp.ok(public.initialize_draft(v_season, 3), 'admin starting');

  v_order := public.draft_order_team_ids(v_draft);
  SELECT array_agg(dp.player_id ORDER BY array_position(v_order, dp.team_id)) INTO v_cap
    FROM public.draft_picks dp WHERE dp.draft_id = v_draft AND dp.position_bucket = 1;
  IF public.draft_current_team(v_draft) <> v_order[1] THEN RAISE EXCEPTION 'FAIL: first team not on the clock'; END IF;

  -- Captain 2 can't pick on captain 1's turn, for either team; a member can't pick.
  PERFORM pg_temp.sign_in(v_cap[2]);
  v_player := pg_temp.next_player(v_draft);
  PERFORM pg_temp.refused(public.make_draft_pick(v_draft, v_order[2], v_player, NULL), 'pick out of turn');
  PERFORM pg_temp.refused(public.make_draft_pick(v_draft, v_order[1], v_player, NULL), 'pick for another team');
  PERFORM pg_temp.sign_in(v_member);
  PERFORM pg_temp.refused(public.make_draft_pick(v_draft, v_order[1], v_player, v_admin), 'member passing an admin id');

  -- Captain 1 picks; the pick records the captain's login and lands on the roster.
  PERFORM pg_temp.sign_in(v_cap[1]);
  PERFORM pg_temp.ok(public.make_draft_pick(v_draft, v_order[1], v_player, gen_random_uuid()), 'captain 1 pick');
  IF (SELECT picked_by FROM public.draft_picks WHERE draft_id = v_draft AND player_id = v_player)
     IS DISTINCT FROM (SELECT auth_user_id FROM public.player_auth_mappings WHERE player_id = v_cap[1]) THEN
    RAISE EXCEPTION 'FAIL: picked_by is not the captain''s login';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.team_players WHERE team_id = v_order[1] AND player_id = v_player) THEN
    RAISE EXCEPTION 'FAIL: pick not on roster';
  END IF;

  -- Taken players can't be picked again.
  PERFORM pg_temp.sign_in(v_cap[2]);
  PERFORM pg_temp.refused(public.make_draft_pick(v_draft, v_order[2], v_player, NULL), 'picking a taken player');
  PERFORM pg_temp.ok(public.make_draft_pick(v_draft, v_order[2], pg_temp.next_player(v_draft), NULL), 'captain 2 pick');

  -- Admin picks for team 3; the snake then gives team 3 the next pick.
  PERFORM pg_temp.sign_in(v_admin);
  PERFORM pg_temp.ok(public.make_draft_pick(v_draft, v_order[3], pg_temp.next_player(v_draft), NULL), 'admin pick');
  SELECT * INTO v_d FROM public.drafts WHERE id = v_draft;
  IF v_d.current_round <> 2 OR v_d.snake_direction <> 'reverse' OR public.draft_current_team(v_draft) <> v_order[3] THEN
    RAISE EXCEPTION 'FAIL: after round 1: round %, %, on clock %', v_d.current_round, v_d.snake_direction, public.draft_current_team(v_draft);
  END IF;

  -- A team can't take a second player from a position it has filled.
  SELECT dp.player_id INTO v_player FROM public.draft_picks dp
   WHERE dp.draft_id = v_draft AND dp.team_id IS NULL
     AND dp.position_bucket = (SELECT position_bucket FROM public.draft_picks
                                WHERE draft_id = v_draft AND team_id = v_order[3] AND position_bucket > 1)
   LIMIT 1;
  PERFORM pg_temp.refused(public.make_draft_pick(v_draft, v_order[3], v_player, NULL), 'second player in a filled position');

  -- Undo: admin only; the player returns to the pool and leaves the roster.
  PERFORM pg_temp.ok(public.make_draft_pick(v_draft, v_order[3], pg_temp.next_player(v_draft), NULL), 'team 3 round 2');
  SELECT player_id INTO v_player FROM public.draft_picks WHERE draft_id = v_draft ORDER BY pick_number DESC NULLS LAST LIMIT 1;
  PERFORM pg_temp.sign_in(v_member);
  PERFORM pg_temp.refused(public.undo_last_pick(v_draft), 'member undo');
  PERFORM pg_temp.sign_in(v_admin);
  PERFORM pg_temp.ok(public.undo_last_pick(v_draft), 'admin undo');
  IF EXISTS (SELECT 1 FROM public.team_players WHERE player_id = v_player AND team_id = v_order[3])
     OR NOT EXISTS (SELECT 1 FROM public.draft_picks WHERE draft_id = v_draft AND player_id = v_player AND team_id IS NULL) THEN
    RAISE EXCEPTION 'FAIL: undo did not return the player to the pool';
  END IF;
  IF public.draft_current_team(v_draft) <> v_order[3] THEN RAISE EXCEPTION 'FAIL: undo did not rewind the turn'; END IF;

  -- Finish: 15 picks complete the draft after round 5, every team has six.
  v_n := 0;
  WHILE (SELECT status FROM public.drafts WHERE id = v_draft) = 'in_progress' AND v_n < 20 LOOP
    PERFORM pg_temp.ok(public.make_draft_pick(v_draft, public.draft_current_team(v_draft), pg_temp.next_player(v_draft), NULL), 'finishing');
    v_n := v_n + 1;
  END LOOP;
  IF v_n <> 12 THEN RAISE EXCEPTION 'FAIL: took % more picks, expected 12', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.team_players WHERE team_id = ANY (v_order);
  IF v_n <> 18 THEN RAISE EXCEPTION 'FAIL: rosters hold %, expected 18', v_n; END IF;
  IF (SELECT count(DISTINCT position) FROM public.team_players WHERE team_id = v_order[2]) <> 6 THEN
    RAISE EXCEPTION 'FAIL: team 2 positions not 1-6';
  END IF;
  PERFORM pg_temp.refused(public.cancel_draft(v_draft), 'cancelling a finished draft');

  -- Defending Champions: 4 teams, 3 draft. Champions are the six highest
  -- indexes here so the drafting captains are players 1-3.
  UPDATE public.players SET is_active = true WHERE id = ANY (v_p);
  FOR i IN 1..6 LOOP
    v_champs := v_champs || pg_temp.member('Champ ' || i, 20 + i);
  END LOOP;
  v_res := public.schedule_draft_with_champion(v_season2, 4, now(),
    (SELECT jsonb_agg(jsonb_build_object('player_id', v_champs[k], 'position_bucket', k)) FROM generate_series(1, 6) k));
  PERFORM pg_temp.ok(v_res, 'champion schedule');
  v_draft := (v_res->>'draft_id')::uuid;
  v_team := (v_res->>'champion_team_id')::uuid;

  IF (SELECT count(*) FROM public.team_players WHERE team_id = v_team) <> 6 THEN
    RAISE EXCEPTION 'FAIL: champion roster not filled';
  END IF;
  IF EXISTS (SELECT 1 FROM public.draft_picks WHERE draft_id = v_draft AND team_id IS NULL AND player_id = ANY (v_champs)) THEN
    RAISE EXCEPTION 'FAIL: champion in the pool';
  END IF;
  -- Shuffle several times: the champion team is never in the pick order.
  FOR i IN 1..5 LOOP
    PERFORM pg_temp.ok(public.randomize_team_order(v_season2), 'champion shuffle');
    IF EXISTS (SELECT 1 FROM public.draft_pick_sequence(v_draft) WHERE team_id = v_team) THEN
      RAISE EXCEPTION 'FAIL: full champion team has picks';
    END IF;
    IF (SELECT name FROM public.teams WHERE id = v_team) <> 'Defending Champions' THEN RAISE EXCEPTION 'FAIL: champion team renamed'; END IF;
  END LOOP;

  PERFORM pg_temp.ok(public.initialize_draft(v_season2, 4), 'champion start');
  -- A champion-mode captain (not an admin) can pick on their turn.
  SELECT player_id INTO v_player FROM public.draft_picks
   WHERE draft_id = v_draft AND position_bucket = 1 AND team_id = public.draft_current_team(v_draft);
  PERFORM pg_temp.sign_in(v_player);
  PERFORM pg_temp.ok(public.make_draft_pick(v_draft, public.draft_current_team(v_draft), pg_temp.next_player(v_draft), NULL), 'champion-mode captain pick');
  PERFORM pg_temp.sign_in(v_admin);
  v_n := 1;
  WHILE (SELECT status FROM public.drafts WHERE id = v_draft) = 'in_progress' AND v_n < 20 LOOP
    IF public.draft_current_team(v_draft) = v_team THEN RAISE EXCEPTION 'FAIL: champion team on the clock'; END IF;
    PERFORM pg_temp.ok(public.make_draft_pick(v_draft, public.draft_current_team(v_draft), pg_temp.next_player(v_draft), NULL), 'champion-mode finishing');
    v_n := v_n + 1;
  END LOOP;
  IF v_n <> 15 THEN RAISE EXCEPTION 'FAIL: champion draft took % picks, expected 15', v_n; END IF;

  -- Cancel before the start removes the draft and its teams; the season can be
  -- scheduled again.
  PERFORM pg_temp.ok(public.schedule_draft(v_season3, 3, now() + interval '1 day'), 'schedule to cancel');
  SELECT id INTO v_draft FROM public.drafts WHERE season_id = v_season3;
  PERFORM pg_temp.sign_in(v_member);
  PERFORM pg_temp.refused(public.cancel_draft(v_draft), 'member cancel');
  PERFORM pg_temp.sign_in(v_admin);
  PERFORM pg_temp.ok(public.cancel_draft(v_draft), 'admin cancel');
  IF EXISTS (SELECT 1 FROM public.drafts WHERE season_id = v_season3)
     OR EXISTS (SELECT 1 FROM public.teams WHERE season_id = v_season3) THEN
    RAISE EXCEPTION 'FAIL: cancel left the draft or teams';
  END IF;
  PERFORM pg_temp.ok(public.schedule_draft(v_season3, 3, now()), 'reschedule after cancel');

  -- Champion team with an open position: position 1 is required.
  PERFORM pg_temp.refused(public.schedule_draft_with_champion(v_season4, 4, now(),
    (SELECT jsonb_agg(jsonb_build_object('player_id', v_champs[k], 'position_bucket', k)) FROM generate_series(2, 6) k)),
    'champion team without position 1');
  -- Champ 3 left: the team keeps positions 1, 2, 4, 5, 6 and drafts a position 3
  -- player in round 1 only. Champ 3 is back in the pool as an active player.
  v_res := public.schedule_draft_with_champion(v_season4, 4, now(),
    (SELECT jsonb_agg(jsonb_build_object('player_id', v_champs[k], 'position_bucket', k)) FROM unnest(ARRAY[1, 2, 4, 5, 6]) k));
  PERFORM pg_temp.ok(v_res, 'champion schedule with an open position');
  v_draft := (v_res->>'draft_id')::uuid;
  v_team := (v_res->>'champion_team_id')::uuid;
  SELECT count(*) INTO v_n FROM public.draft_picks WHERE draft_id = v_draft AND team_id IS NULL AND position_bucket = 3;
  IF v_n <> 4 THEN RAISE EXCEPTION 'FAIL: position 3 pool has %, expected 4', v_n; END IF;
  IF (SELECT count(*) FROM public.draft_pick_sequence(v_draft)) <> 16 THEN RAISE EXCEPTION 'FAIL: open-slot sequence length'; END IF;
  IF (SELECT array_agg(round) FROM public.draft_pick_sequence(v_draft) WHERE team_id = v_team) <> ARRAY[1] THEN
    RAISE EXCEPTION 'FAIL: champion team should pick in round 1 only';
  END IF;
  PERFORM pg_temp.ok(public.randomize_team_order(v_season4), 'open-slot shuffle');
  IF (SELECT name FROM public.teams WHERE id = v_team) <> 'Defending Champions' THEN RAISE EXCEPTION 'FAIL: champion team renamed'; END IF;
  PERFORM pg_temp.ok(public.initialize_draft(v_season4, 4), 'open-slot start');
  v_n := 0;
  WHILE (SELECT status FROM public.drafts WHERE id = v_draft) = 'in_progress' AND v_n < 30 LOOP
    v_res := public.get_draft_clock(v_draft);
    IF (v_res->>'on_clock_team_id')::uuid = v_team AND (v_res->>'round')::integer <> 1 THEN
      RAISE EXCEPTION 'FAIL: champion team on the clock in round %', v_res->>'round';
    END IF;
    IF (v_res->>'on_clock_team_id')::uuid = v_team THEN
      -- Its captain (position 1 champion) can make the pick.
      PERFORM pg_temp.sign_in(v_champs[1]);
    END IF;
    PERFORM pg_temp.ok(public.make_draft_pick(v_draft, public.draft_current_team(v_draft), pg_temp.next_player(v_draft), NULL), 'open-slot finishing');
    PERFORM pg_temp.sign_in(v_admin);
    v_n := v_n + 1;
  END LOOP;
  IF v_n <> 16 THEN RAISE EXCEPTION 'FAIL: open-slot draft took % picks, expected 16', v_n; END IF;
  IF (SELECT array_agg(position ORDER BY position) FROM public.team_players WHERE team_id = v_team) <> ARRAY[1, 2, 3, 4, 5, 6] THEN
    RAISE EXCEPTION 'FAIL: champion roster not completed';
  END IF;
  -- Undo of the last pick reopens the draft.
  PERFORM pg_temp.ok(public.undo_last_pick(v_draft), 'undo after completion');
  IF (SELECT status FROM public.drafts WHERE id = v_draft) <> 'in_progress' THEN RAISE EXCEPTION 'FAIL: undo did not reopen'; END IF;

  -- Not enough active players: refused, nothing left behind.
  UPDATE public.players SET is_active = false WHERE id = ANY (v_p[1:5]);
  INSERT INTO public.seasons (id, name, start_date, end_date) VALUES (gen_random_uuid(), 'Draft Short', '2034-04-01', '2034-08-01')
    RETURNING id INTO v_season;
  PERFORM pg_temp.refused(public.schedule_draft(v_season, 5, now()), 'schedule with too few players');
  IF EXISTS (SELECT 1 FROM public.drafts WHERE season_id = v_season) THEN RAISE EXCEPTION 'FAIL: short schedule left a draft'; END IF;

  RAISE NOTICE 'season_draft: all checks passed';
END $$;

ROLLBACK;
