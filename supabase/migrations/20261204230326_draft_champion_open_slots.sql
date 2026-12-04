-- Defending Champions with open slots.
--
-- If a champion player leaves, the champion team is scheduled with fewer than six
-- players (position 1 must stay filled) and drafts the open positions: it goes
-- into the random draw with the other teams and picks in rounds 1..k, where k is
-- its number of open positions, then the snake skips it. A full champion team
-- never picks. The pool gets one extra player in each open position.
--
-- Pick order is now an explicit sequence (draft_pick_sequence): rounds 1-5 over
-- the teams in draw order, snaking, including each team only while it still has
-- picks to make. Picks made = draft_picks rows with a round_number (drafted;
-- captains and pre-filled champion players have none).

-- All season teams in draw order (the champion team included, wherever the
-- shuffle put it).
CREATE OR REPLACE FUNCTION public.draft_order_team_ids(p_draft_id uuid)
RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(t.id ORDER BY t.created_at, t.id), '{}'::uuid[])
    FROM public.drafts d
    JOIN public.teams t ON t.season_id = d.season_id
   WHERE d.id = p_draft_id;
$$;

-- Every pick of the draft in order: 5 for each regular team, and for the
-- champion team one per open position.
CREATE OR REPLACE FUNCTION public.draft_pick_sequence(p_draft_id uuid)
RETURNS TABLE (pick_no integer, round integer, pick_in_round integer, team_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  WITH d AS (
    SELECT * FROM public.drafts WHERE id = p_draft_id
  ),
  teams AS (
    SELECT o.team_id, o.ord,
           CASE WHEN o.team_id = d.champion_team_id
                THEN 5 - (SELECT count(*) FROM public.draft_picks dp
                           WHERE dp.draft_id = p_draft_id AND dp.team_id = o.team_id
                             AND dp.position_bucket > 1 AND dp.round_number IS NULL)::integer
                ELSE 5 END AS picks
      FROM d
      CROSS JOIN LATERAL unnest(public.draft_order_team_ids(p_draft_id)) WITH ORDINALITY AS o(team_id, ord)
  ),
  slots AS (
    SELECT r.round, t.team_id,
           CASE WHEN r.round % 2 = 1 THEN t.ord ELSE -t.ord END AS k
      FROM generate_series(1, 5) AS r(round)
      JOIN teams t ON t.picks >= r.round
  )
  SELECT (row_number() OVER (ORDER BY s.round, s.k))::integer,
         s.round,
         (row_number() OVER (PARTITION BY s.round ORDER BY s.k))::integer,
         s.team_id
    FROM slots s
   ORDER BY 1;
$$;

-- Internal: picks made so far.
CREATE OR REPLACE FUNCTION public.draft_picks_made(p_draft_id uuid)
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::integer FROM public.draft_picks
   WHERE draft_id = p_draft_id AND team_id IS NOT NULL
     AND position_bucket > 1 AND round_number IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.draft_current_team(p_draft_id uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.team_id
    FROM public.drafts d
    JOIN public.draft_pick_sequence(p_draft_id) s ON s.pick_no = public.draft_picks_made(p_draft_id) + 1
   WHERE d.id = p_draft_id AND d.status = 'in_progress';
$$;

-- What the draft boards show: the team on the clock and every pick still to come.
CREATE OR REPLACE FUNCTION public.get_draft_clock(p_draft_id uuid)
RETURNS json
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  WITH made AS (SELECT public.draft_picks_made(p_draft_id) AS n),
  seq AS (SELECT * FROM public.draft_pick_sequence(p_draft_id))
  SELECT json_build_object(
    'status',          d.status,
    'picks_made',      made.n,
    'total_picks',     (SELECT count(*) FROM seq),
    'round',           cur.round,
    'pick_in_round',   cur.pick_in_round,
    'picks_in_round',  (SELECT count(*) FROM seq WHERE seq.round = cur.round),
    'on_clock_team_id', CASE WHEN d.status = 'in_progress' THEN cur.team_id END,
    'upcoming_team_ids', COALESCE((SELECT json_agg(seq.team_id ORDER BY seq.pick_no) FROM seq WHERE seq.pick_no > made.n), '[]'::json)
  )
    FROM public.drafts d
    CROSS JOIN made
    LEFT JOIN seq cur ON cur.pick_no = made.n + 1
   WHERE d.id = p_draft_id;
$$;

GRANT EXECUTE ON FUNCTION public.draft_pick_sequence(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_draft_clock(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.draft_pick_sequence(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_draft_clock(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.draft_picks_made(uuid) FROM PUBLIC, anon, authenticated;

-- Internal: round / pick from the sequence; completes when the sequence is done
-- or the pool is empty.
CREATE OR REPLACE FUNCTION public.draft_sync_position(p_draft_id uuid)
RETURNS public.drafts
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_d    public.drafts;
  v_made integer := public.draft_picks_made(p_draft_id);
  v_next record;
  v_pool integer;
BEGIN
  SELECT * INTO v_next FROM public.draft_pick_sequence(p_draft_id) s WHERE s.pick_no = v_made + 1;
  SELECT count(*) INTO v_pool
    FROM public.draft_picks
   WHERE draft_id = p_draft_id AND team_id IS NULL AND position_bucket > 1;

  UPDATE public.drafts
     SET current_round      = COALESCE(v_next.round, 6),
         current_pick_index = COALESCE(v_next.pick_in_round - 1, 0),
         snake_direction    = CASE WHEN COALESCE(v_next.round, 6) % 2 = 1 THEN 'forward' ELSE 'reverse' END,
         status             = CASE WHEN v_next.team_id IS NULL OR v_pool = 0 THEN 'completed' ELSE 'in_progress' END,
         updated_at         = now()
   WHERE id = p_draft_id
  RETURNING * INTO v_d;

  RETURN v_d;
END;
$$;

REVOKE ALL ON FUNCTION public.draft_sync_position(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.make_draft_pick(p_draft_id uuid, p_team_id uuid, p_player_id uuid, p_picked_by uuid)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller   uuid := public.current_player_id();
  v_draft    public.drafts;
  v_on_clock uuid;
  v_pick     public.draft_picks;
  v_made     integer;
BEGIN
  -- p_picked_by is ignored: the picker is whoever is signed in.
  IF v_caller IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Sign in to make a pick');
  END IF;

  SELECT * INTO v_draft FROM public.drafts WHERE id = p_draft_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Draft not found');
  END IF;
  IF v_draft.status <> 'in_progress' THEN
    RETURN json_build_object('success', false, 'error', 'Draft is not in progress');
  END IF;

  v_on_clock := public.draft_current_team(p_draft_id);
  IF v_on_clock IS NULL OR p_team_id IS DISTINCT FROM v_on_clock THEN
    RETURN json_build_object('success', false, 'error', 'It is not this team''s turn. Refresh the draft board.');
  END IF;

  IF NOT public.is_admin(v_caller) AND NOT EXISTS (
       SELECT 1 FROM public.draft_picks
        WHERE draft_id = p_draft_id AND team_id = p_team_id
          AND position_bucket = 1 AND player_id = v_caller
     ) THEN
    RETURN json_build_object('success', false, 'error', 'Only this team''s captain or an admin can make this pick');
  END IF;

  SELECT * INTO v_pick
    FROM public.draft_picks
   WHERE draft_id = p_draft_id AND player_id = p_player_id
     AND team_id IS NULL AND position_bucket > 1
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Player is not available');
  END IF;

  IF EXISTS (
       SELECT 1 FROM public.draft_picks
        WHERE draft_id = p_draft_id AND team_id = p_team_id
          AND position_bucket = v_pick.position_bucket
     ) THEN
    RETURN json_build_object('success', false, 'error',
      format('This team already has a position %s player', v_pick.position_bucket));
  END IF;

  v_made := public.draft_picks_made(p_draft_id);

  UPDATE public.draft_picks
     SET team_id      = p_team_id,
         picked_at    = now(),
         picked_by    = auth.uid(),
         round_number = v_draft.current_round,
         pick_number  = v_made + 1
   WHERE id = v_pick.id;

  INSERT INTO public.team_players (team_id, player_id, position)
  VALUES (p_team_id, p_player_id, v_pick.position_bucket);

  v_draft := public.draft_sync_position(p_draft_id);

  RETURN json_build_object(
    'success',         true,
    'draft_completed', v_draft.status = 'completed',
    'message',         CASE WHEN v_draft.status = 'completed' THEN 'Draft completed!' ELSE 'Pick successful!' END,
    'pick_number',     v_made + 1,
    'position_bucket', v_pick.position_bucket,
    'next_round',      v_draft.current_round,
    'next_pick_index', v_draft.current_pick_index
  );
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

CREATE OR REPLACE FUNCTION public.undo_last_pick(p_draft_id uuid)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_draft  public.drafts;
  v_pick   public.draft_picks;
  v_player text;
  v_team   text;
BEGIN
  IF NOT public.is_app_admin() THEN
    RETURN json_build_object('success', false, 'error', 'Admin access required');
  END IF;

  SELECT * INTO v_draft FROM public.drafts WHERE id = p_draft_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Draft not found');
  END IF;
  IF v_draft.status NOT IN ('in_progress', 'completed') THEN
    RETURN json_build_object('success', false, 'error', 'Draft has not started');
  END IF;

  SELECT * INTO v_pick
    FROM public.draft_picks
   WHERE draft_id = p_draft_id AND team_id IS NOT NULL
     AND position_bucket > 1 AND round_number IS NOT NULL
   ORDER BY pick_number DESC NULLS LAST, picked_at DESC NULLS LAST
   LIMIT 1
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'No picks to undo');
  END IF;

  SELECT name INTO v_player FROM public.players WHERE id = v_pick.player_id;
  SELECT name INTO v_team FROM public.teams WHERE id = v_pick.team_id;

  DELETE FROM public.team_players WHERE team_id = v_pick.team_id AND player_id = v_pick.player_id;

  UPDATE public.draft_picks
     SET team_id = NULL, picked_at = NULL, picked_by = NULL, round_number = NULL, pick_number = NULL
   WHERE id = v_pick.id;

  PERFORM public.draft_sync_position(p_draft_id);

  RETURN json_build_object(
    'success', true,
    'undone_pick', json_build_object('player_name', v_player, 'team_name', v_team)
  );
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Internal: drafting teams, captains and pool. p_open_buckets: champion
-- positions that are open, each adding one player to that position's pool.
DROP FUNCTION IF EXISTS public.draft_build_teams_and_pool(uuid, uuid, integer, uuid[]);

CREATE OR REPLACE FUNCTION public.draft_build_teams_and_pool(
  p_draft_id uuid, p_season_id uuid, p_team_count integer, p_exclude uuid[], p_open_buckets integer[])
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now       timestamptz := now();
  v_available integer;
  v_needed    integer := p_team_count * 6 + COALESCE(cardinality(p_open_buckets), 0);
  v_offset    integer := p_team_count;
  v_size      integer;
  b           integer;
BEGIN
  SELECT count(*) INTO v_available
    FROM public.players
   WHERE is_active AND NOT (id = ANY (p_exclude));
  IF v_available < v_needed THEN
    RAISE EXCEPTION 'Not enough active players: the draft needs %, but % are active', v_needed, v_available;
  END IF;

  INSERT INTO public.teams (season_id, name, created_at)
  SELECT p_season_id, 'Team ' || lpad(i::text, 2, '0'), v_now + make_interval(secs => i)
    FROM generate_series(1, p_team_count) i;

  -- Active players by index (no index last), then name: the first team_count are
  -- captains, then each position 2-6 in turn.
  CREATE TEMP TABLE _draft_ranked ON COMMIT DROP AS
  SELECT id AS player_id,
         row_number() OVER (ORDER BY ("index" IS NULL), "index", name, id) AS rn
    FROM public.players
   WHERE is_active AND NOT (id = ANY (p_exclude));

  CREATE TEMP TABLE _draft_teams ON COMMIT DROP AS
  SELECT id AS team_id, row_number() OVER (ORDER BY created_at, id) AS team_no
    FROM public.teams
   WHERE season_id = p_season_id AND created_at > v_now;

  INSERT INTO public.team_players (team_id, player_id, position)
  SELECT t.team_id, r.player_id, 1
    FROM _draft_ranked r JOIN _draft_teams t ON t.team_no = r.rn
   WHERE r.rn <= p_team_count;

  INSERT INTO public.draft_picks (draft_id, team_id, player_id, position_bucket, picked_at)
  SELECT p_draft_id, t.team_id, r.player_id, 1, now()
    FROM _draft_ranked r JOIN _draft_teams t ON t.team_no = r.rn
   WHERE r.rn <= p_team_count;

  FOR b IN 2..6 LOOP
    v_size := p_team_count + CASE WHEN b = ANY (COALESCE(p_open_buckets, '{}')) THEN 1 ELSE 0 END;
    INSERT INTO public.draft_picks (draft_id, team_id, player_id, position_bucket)
    SELECT p_draft_id, NULL, r.player_id, b
      FROM _draft_ranked r
     WHERE r.rn > v_offset AND r.rn <= v_offset + v_size;
    v_offset := v_offset + v_size;
  END LOOP;

  DROP TABLE _draft_ranked;
  DROP TABLE _draft_teams;
END;
$$;

REVOKE ALL ON FUNCTION public.draft_build_teams_and_pool(uuid, uuid, integer, uuid[], integer[]) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.schedule_draft(p_season_id uuid, p_team_count integer, p_draft_date timestamptz)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_draft_id uuid;
BEGIN
  IF NOT public.is_app_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  PERFORM public.draft_assert_season_ready(p_season_id);

  INSERT INTO public.drafts (season_id, team_count, status, current_round, current_pick_index, snake_direction, draft_date)
  VALUES (p_season_id, p_team_count, 'scheduled', 1, 0, 'forward', p_draft_date)
  RETURNING id INTO v_draft_id;

  PERFORM public.draft_build_teams_and_pool(v_draft_id, p_season_id, p_team_count, '{}'::uuid[], '{}'::integer[]);

  RETURN json_build_object('success', true, 'draft_id', v_draft_id,
    'message', 'Draft scheduled with teams, captains, and full player pool');
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- p_team_count includes the champion team. p_champion_players: 1-6 entries
-- {player_id, position_bucket}; position 1 is required, missing positions 2-6
-- are drafted by the champion team.
CREATE OR REPLACE FUNCTION public.schedule_draft_with_champion(
  p_season_id uuid, p_team_count integer, p_draft_date timestamptz, p_champion_players jsonb)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_draft_id uuid;
  v_team_id  uuid;
  v_regular  integer := p_team_count - 1;
  v_ids      uuid[];
  v_buckets  integer[];
  v_open     integer[];
BEGIN
  IF NOT public.is_app_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF v_regular < 2 THEN
    RAISE EXCEPTION 'Need at least 3 total teams (2 drafting + 1 champion)';
  END IF;
  IF jsonb_typeof(p_champion_players) <> 'array' OR jsonb_array_length(p_champion_players) NOT BETWEEN 1 AND 6 THEN
    RAISE EXCEPTION 'Choose 1 to 6 champion players';
  END IF;

  SELECT array_agg((e->>'player_id')::uuid), array_agg((e->>'position_bucket')::integer)
    INTO v_ids, v_buckets
    FROM jsonb_array_elements(p_champion_players) e;
  IF (SELECT count(DISTINCT x) FROM unnest(v_ids) x) <> cardinality(v_ids) THEN
    RAISE EXCEPTION 'Each champion position needs a different player';
  END IF;
  IF (SELECT count(DISTINCT x) FROM unnest(v_buckets) x) <> cardinality(v_buckets)
     OR EXISTS (SELECT 1 FROM unnest(v_buckets) x WHERE x IS NULL OR x NOT BETWEEN 1 AND 6) THEN
    RAISE EXCEPTION 'Champion positions must be 1 to 6, each used once';
  END IF;
  IF NOT (1 = ANY (v_buckets)) THEN
    RAISE EXCEPTION 'The champion team needs its position 1 player: position 1 players are captains and are never in the draft pool';
  END IF;
  IF (SELECT count(*) FROM public.players WHERE id = ANY (v_ids)) <> cardinality(v_ids) THEN
    RAISE EXCEPTION 'A champion player was not found';
  END IF;

  SELECT COALESCE(array_agg(b ORDER BY b), '{}') INTO v_open
    FROM generate_series(2, 6) b WHERE NOT (b = ANY (v_buckets));

  PERFORM public.draft_assert_season_ready(p_season_id);

  -- team_count = teams picking in round 1: the champion team too when it has
  -- open positions.
  INSERT INTO public.drafts (season_id, team_count, status, current_round, current_pick_index, snake_direction, draft_date)
  VALUES (p_season_id, v_regular + CASE WHEN cardinality(v_open) > 0 THEN 1 ELSE 0 END,
          'scheduled', 1, 0, 'forward', p_draft_date)
  RETURNING id INTO v_draft_id;

  PERFORM public.draft_build_teams_and_pool(v_draft_id, p_season_id, v_regular, v_ids, v_open);

  INSERT INTO public.teams (season_id, name, created_at)
  VALUES (p_season_id, 'Defending Champions', now() + make_interval(secs => p_team_count + 1))
  RETURNING id INTO v_team_id;

  UPDATE public.drafts SET champion_team_id = v_team_id WHERE id = v_draft_id;

  INSERT INTO public.team_players (team_id, player_id, position)
  SELECT v_team_id, (e->>'player_id')::uuid, (e->>'position_bucket')::integer
    FROM jsonb_array_elements(p_champion_players) e;

  -- Pre-filled (no round_number): not counted as drafted picks.
  INSERT INTO public.draft_picks (draft_id, team_id, player_id, position_bucket, picked_at)
  SELECT v_draft_id, v_team_id, (e->>'player_id')::uuid, (e->>'position_bucket')::integer, now()
    FROM jsonb_array_elements(p_champion_players) e;

  RETURN json_build_object('success', true, 'draft_id', v_draft_id, 'champion_team_id', v_team_id,
                           'champion_open_positions', to_json(v_open));
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Shuffle the draw before the draft starts. Teams are named after their
-- captains; the champion team keeps its name, joins the draw when it has open
-- positions, and otherwise stays last.
CREATE OR REPLACE FUNCTION public.randomize_team_order(p_season_id uuid)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_draft     public.drafts;
  v_count     integer;
  v_champ_in  boolean := false;
BEGIN
  IF NOT public.is_app_admin() THEN
    RETURN json_build_object('success', false, 'error', 'Admin access required');
  END IF;

  SELECT * INTO v_draft FROM public.drafts WHERE season_id = p_season_id FOR UPDATE;
  IF FOUND AND v_draft.status <> 'scheduled' THEN
    RETURN json_build_object('success', false, 'error', 'Can only shuffle teams while draft is scheduled');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.teams WHERE season_id = p_season_id) THEN
    RETURN json_build_object('success', false, 'error', 'No teams found for season');
  END IF;

  IF v_draft.champion_team_id IS NOT NULL THEN
    v_champ_in := EXISTS (SELECT 1 FROM public.draft_pick_sequence(v_draft.id) s
                           WHERE s.team_id = v_draft.champion_team_id);
  END IF;

  WITH shuffled AS (
    SELECT t.id,
           row_number() OVER (ORDER BY random()) AS pos,
           COALESCE(NULLIF(regexp_replace(trim(p.name), '^.*\s', ''), ''), NULLIF(trim(p.name), '')) AS captain_last_name
      FROM public.teams t
      LEFT JOIN public.draft_picks dp
        ON dp.draft_id = v_draft.id AND dp.team_id = t.id AND dp.position_bucket = 1
      LEFT JOIN public.players p ON p.id = dp.player_id
     WHERE t.season_id = p_season_id
       AND (v_champ_in OR t.id IS DISTINCT FROM v_draft.champion_team_id)
  )
  UPDATE public.teams t
     SET name       = CASE WHEN t.id = v_draft.champion_team_id THEN t.name
                           ELSE COALESCE(s.captain_last_name, 'Captain TBD') END,
         created_at = now() + make_interval(secs => s.pos)
    FROM shuffled s
   WHERE t.id = s.id;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_draft.champion_team_id IS NOT NULL AND NOT v_champ_in THEN
    UPDATE public.teams SET created_at = now() + make_interval(secs => v_count + 1)
     WHERE id = v_draft.champion_team_id;
  END IF;

  RETURN json_build_object('success', true, 'team_count', v_count);
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;
