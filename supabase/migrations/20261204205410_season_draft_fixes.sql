-- Season draft fixes (review of the 2026 draft).
--
-- 1. Picks: the picker is whoever is signed in (p_picked_by is ignored, so builds
--    already in the stores keep working). Only the captain of the team on the
--    clock, or an admin, can pick, and only for that team. The draft row is locked
--    so two picks at once can't both land. A team can't take a second player from
--    a position it has filled. The draft completes after five rounds (positions 2-6).
-- 2. Draft position (round, pick, direction) is derived from the number of picks
--    made, so picks, undo and start always agree.
-- 3. Admin-only checks on every admin draft action.
-- 4. undo_last_pick and cancel_draft RPCs (the apps used direct table writes,
--    which RLS silently ignored).
-- 5. Scheduling refuses a season that already has a draft or teams, rolls back
--    completely on any error, and gives teams distinct created_at values so the
--    pick order is defined.
-- 6. Defending Champions mode: the champion team is recorded on the draft
--    (drafts.champion_team_id) instead of being guessed from created_at, and its
--    players and the captains get team_players rows.
-- 7. Draft reminders look for 'scheduled' drafts (they looked for 'setup', which
--    scheduled drafts never have) and go to everyone in the draft.

ALTER TABLE public.drafts
  ADD COLUMN IF NOT EXISTS champion_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.drafts.champion_team_id IS
  'Defending Champions team: pre-filled, never on the clock. NULL when the draft has no champion team.';

-- ---------------------------------------------------------------------------
-- Pick order
-- ---------------------------------------------------------------------------

-- Drafting teams in pick order (round 1 order), champion team excluded.
CREATE OR REPLACE FUNCTION public.draft_order_team_ids(p_draft_id uuid)
RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(t.id ORDER BY t.created_at, t.id), '{}'::uuid[])
    FROM public.drafts d
    JOIN public.teams t ON t.season_id = d.season_id
   WHERE d.id = p_draft_id
     AND t.id IS DISTINCT FROM d.champion_team_id;
$$;

-- The team on the clock, or NULL when the draft isn't in progress.
CREATE OR REPLACE FUNCTION public.draft_current_team(p_draft_id uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
           WHEN d.status <> 'in_progress' THEN NULL
           WHEN d.snake_direction = 'forward' THEN o.ids[d.current_pick_index + 1]
           ELSE o.ids[d.team_count - d.current_pick_index]
         END
    FROM public.drafts d
    CROSS JOIN LATERAL (SELECT (public.draft_order_team_ids(d.id))[1:d.team_count] AS ids) o
   WHERE d.id = p_draft_id;
$$;

GRANT EXECUTE ON FUNCTION public.draft_order_team_ids(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.draft_current_team(uuid) TO authenticated;

-- Internal: set round / pick / direction from the picks made, and complete the
-- draft after five rounds or when the pool is empty. Not callable by clients.
CREATE OR REPLACE FUNCTION public.draft_sync_position(p_draft_id uuid)
RETURNS public.drafts
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_d     public.drafts;
  v_made  integer;
  v_pool  integer;
  v_round integer;
BEGIN
  SELECT * INTO v_d FROM public.drafts WHERE id = p_draft_id;

  SELECT count(*) INTO v_made
    FROM public.draft_picks
   WHERE draft_id = p_draft_id
     AND team_id IS NOT NULL
     AND position_bucket > 1
     AND team_id IS DISTINCT FROM v_d.champion_team_id;

  SELECT count(*) INTO v_pool
    FROM public.draft_picks
   WHERE draft_id = p_draft_id AND team_id IS NULL AND position_bucket > 1;

  v_round := v_made / v_d.team_count + 1;

  UPDATE public.drafts
     SET current_round      = v_round,
         current_pick_index = v_made % v_d.team_count,
         snake_direction    = CASE WHEN v_round % 2 = 1 THEN 'forward' ELSE 'reverse' END,
         status             = CASE WHEN v_round > 5 OR v_pool = 0 THEN 'completed' ELSE 'in_progress' END,
         updated_at         = now()
   WHERE id = p_draft_id
  RETURNING * INTO v_d;

  RETURN v_d;
END;
$$;

REVOKE ALL ON FUNCTION public.draft_sync_position(uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Picks
-- ---------------------------------------------------------------------------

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

  SELECT count(*) INTO v_made
    FROM public.draft_picks
   WHERE draft_id = p_draft_id AND team_id IS NOT NULL AND position_bucket > 1
     AND team_id IS DISTINCT FROM v_draft.champion_team_id;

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

GRANT EXECUTE ON FUNCTION public.make_draft_pick(uuid, uuid, uuid, uuid) TO authenticated;

-- Admin: return the most recent pick to the pool (and off the team's roster).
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
   WHERE draft_id = p_draft_id AND team_id IS NOT NULL AND position_bucket > 1
     AND team_id IS DISTINCT FROM v_draft.champion_team_id
   ORDER BY picked_at DESC NULLS LAST, pick_number DESC NULLS LAST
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

GRANT EXECUTE ON FUNCTION public.undo_last_pick(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Draft lifecycle (admin only)
-- ---------------------------------------------------------------------------

-- Internal: create the drafting teams (distinct created_at = pick order), their
-- captains (lowest indexes) and the pool for positions 2-6, team_count players
-- each. p_exclude: players kept out (the champion team).
CREATE OR REPLACE FUNCTION public.draft_build_teams_and_pool(
  p_draft_id uuid, p_season_id uuid, p_team_count integer, p_exclude uuid[])
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now       timestamptz := now();
  v_available integer;
BEGIN
  SELECT count(*) INTO v_available
    FROM public.players
   WHERE is_active AND NOT (id = ANY (p_exclude));
  IF v_available < p_team_count * 6 THEN
    RAISE EXCEPTION 'Not enough active players: % teams need %, but % are active',
      p_team_count, p_team_count * 6, v_available;
  END IF;

  INSERT INTO public.teams (season_id, name, created_at)
  SELECT p_season_id, 'Team ' || lpad(i::text, 2, '0'), v_now + make_interval(secs => i)
    FROM generate_series(1, p_team_count) i;

  -- Active players by index (no index last), then name: the first team_count are
  -- captains, the next 5 * team_count fill positions 2-6.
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

  INSERT INTO public.draft_picks (draft_id, team_id, player_id, round_number, pick_number, position_bucket, picked_at)
  SELECT p_draft_id, t.team_id, r.player_id, NULL, NULL, 1, now()
    FROM _draft_ranked r JOIN _draft_teams t ON t.team_no = r.rn
   WHERE r.rn <= p_team_count;

  INSERT INTO public.draft_picks (draft_id, team_id, player_id, position_bucket)
  SELECT p_draft_id, NULL, r.player_id, 2 + ((r.rn - p_team_count - 1) / p_team_count)::integer
    FROM _draft_ranked r
   WHERE r.rn > p_team_count AND r.rn <= p_team_count * 6;

  DROP TABLE _draft_ranked;
  DROP TABLE _draft_teams;
END;
$$;

REVOKE ALL ON FUNCTION public.draft_build_teams_and_pool(uuid, uuid, integer, uuid[]) FROM PUBLIC, anon, authenticated;

-- Internal: a season can only be drafted once and only before it has teams.
CREATE OR REPLACE FUNCTION public.draft_assert_season_ready(p_season_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_teams integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.seasons WHERE id = p_season_id) THEN
    RAISE EXCEPTION 'Season not found';
  END IF;
  IF EXISTS (SELECT 1 FROM public.drafts WHERE season_id = p_season_id) THEN
    RAISE EXCEPTION 'This season already has a draft. Cancel it before scheduling a new one.';
  END IF;
  SELECT count(*) INTO v_teams FROM public.teams WHERE season_id = p_season_id;
  IF v_teams > 0 THEN
    RAISE EXCEPTION 'This season already has % teams. The draft creates the teams, so remove them first.', v_teams;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.draft_assert_season_ready(uuid) FROM PUBLIC, anon, authenticated;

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

  PERFORM public.draft_build_teams_and_pool(v_draft_id, p_season_id, p_team_count, '{}'::uuid[]);

  RETURN json_build_object('success', true, 'draft_id', v_draft_id,
    'message', 'Draft scheduled with teams, captains, and full player pool');
EXCEPTION WHEN OTHERS THEN
  -- The exception rolls back everything above: no half-built draft is left.
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- p_team_count includes the champion team; p_team_count - 1 teams draft.
CREATE OR REPLACE FUNCTION public.schedule_draft_with_champion(
  p_season_id uuid, p_team_count integer, p_draft_date timestamptz, p_champion_players jsonb)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_draft_id   uuid;
  v_team_id    uuid;
  v_drafting   integer := p_team_count - 1;
  v_ids        uuid[];
BEGIN
  IF NOT public.is_app_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF v_drafting < 2 THEN
    RAISE EXCEPTION 'Need at least 3 total teams (2 drafting + 1 champion)';
  END IF;
  IF jsonb_typeof(p_champion_players) <> 'array' OR jsonb_array_length(p_champion_players) <> 6 THEN
    RAISE EXCEPTION 'Exactly 6 champion players required (one per position)';
  END IF;

  SELECT array_agg((e->>'player_id')::uuid) INTO v_ids FROM jsonb_array_elements(p_champion_players) e;
  IF (SELECT count(DISTINCT x) FROM unnest(v_ids) x) <> 6 THEN
    RAISE EXCEPTION 'Each champion position needs a different player';
  END IF;
  IF (SELECT array_agg((e->>'position_bucket')::integer ORDER BY (e->>'position_bucket')::integer)
        FROM jsonb_array_elements(p_champion_players) e) <> ARRAY[1, 2, 3, 4, 5, 6] THEN
    RAISE EXCEPTION 'Champion players must fill positions 1 to 6 once each';
  END IF;
  IF (SELECT count(*) FROM public.players WHERE id = ANY (v_ids)) <> 6 THEN
    RAISE EXCEPTION 'A champion player was not found';
  END IF;

  PERFORM public.draft_assert_season_ready(p_season_id);

  INSERT INTO public.drafts (season_id, team_count, status, current_round, current_pick_index, snake_direction, draft_date)
  VALUES (p_season_id, v_drafting, 'scheduled', 1, 0, 'forward', p_draft_date)
  RETURNING id INTO v_draft_id;

  PERFORM public.draft_build_teams_and_pool(v_draft_id, p_season_id, v_drafting, v_ids);

  -- Champion team last in created_at order, and recorded on the draft.
  INSERT INTO public.teams (season_id, name, created_at)
  VALUES (p_season_id, 'Defending Champions', now() + make_interval(secs => p_team_count + 1))
  RETURNING id INTO v_team_id;

  UPDATE public.drafts SET champion_team_id = v_team_id WHERE id = v_draft_id;

  INSERT INTO public.team_players (team_id, player_id, position)
  SELECT v_team_id, (e->>'player_id')::uuid, (e->>'position_bucket')::integer
    FROM jsonb_array_elements(p_champion_players) e;

  INSERT INTO public.draft_picks (draft_id, team_id, player_id, position_bucket, picked_at)
  SELECT v_draft_id, v_team_id, (e->>'player_id')::uuid, (e->>'position_bucket')::integer, now()
    FROM jsonb_array_elements(p_champion_players) e;

  RETURN json_build_object('success', true, 'draft_id', v_draft_id, 'champion_team_id', v_team_id);
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.schedule_draft(uuid, integer, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.schedule_draft_with_champion(uuid, integer, timestamptz, jsonb) TO authenticated;

-- Start the draft. p_team_count is unused (kept for the existing callers).
CREATE OR REPLACE FUNCTION public.initialize_draft(p_season_id uuid, p_team_count integer)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_draft public.drafts;
BEGIN
  IF NOT public.is_app_admin() THEN
    RETURN json_build_object('success', false, 'error', 'Admin access required');
  END IF;

  SELECT * INTO v_draft FROM public.drafts WHERE season_id = p_season_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'No draft found for this season');
  END IF;
  IF v_draft.status NOT IN ('setup', 'scheduled') THEN
    RETURN json_build_object('success', false, 'error', 'Draft is already ' || replace(v_draft.status, '_', ' '));
  END IF;

  UPDATE public.drafts SET status = 'in_progress', updated_at = now() WHERE id = v_draft.id;
  PERFORM public.draft_sync_position(v_draft.id);

  RETURN json_build_object('success', true, 'draft_id', v_draft.id, 'message', 'Draft started successfully');
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

CREATE OR REPLACE FUNCTION public.close_draft(p_draft_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
BEGIN
  IF NOT public.is_app_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin access required');
  END IF;

  SELECT status INTO v_status FROM public.drafts WHERE id = p_draft_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Draft not found');
  END IF;
  IF v_status NOT IN ('in_progress', 'scheduled', 'setup') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Draft cannot be closed from status: ' || v_status);
  END IF;

  UPDATE public.drafts SET status = 'completed', updated_at = now() WHERE id = p_draft_id;
  RETURN jsonb_build_object('success', true);
END;
$$;

-- Cancel a draft that hasn't started: removes the draft, its pool and the teams
-- it created, so the season can be scheduled again.
CREATE OR REPLACE FUNCTION public.cancel_draft(p_draft_id uuid)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_draft public.drafts;
  v_teams uuid[];
BEGIN
  IF NOT public.is_app_admin() THEN
    RETURN json_build_object('success', false, 'error', 'Admin access required');
  END IF;

  SELECT * INTO v_draft FROM public.drafts WHERE id = p_draft_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Draft not found');
  END IF;
  IF v_draft.status NOT IN ('setup', 'scheduled') THEN
    RETURN json_build_object('success', false, 'error',
      'Only a draft that has not started can be cancelled. Use Undo or Close instead.');
  END IF;

  -- Teams this draft created: those holding its captains, plus the champion team.
  SELECT array_agg(DISTINCT team_id) INTO v_teams
    FROM public.draft_picks
   WHERE draft_id = p_draft_id AND team_id IS NOT NULL;

  IF EXISTS (SELECT 1 FROM public.matches
              WHERE home_team_id = ANY (v_teams) OR away_team_id = ANY (v_teams)) THEN
    RETURN json_build_object('success', false, 'error', 'These teams already have matches; remove the schedule first');
  END IF;

  DELETE FROM public.drafts WHERE id = p_draft_id;           -- cascades to picks and queues
  DELETE FROM public.teams WHERE id = ANY (v_teams);         -- cascades to team_players

  RETURN json_build_object('success', true, 'teams_removed', COALESCE(array_length(v_teams, 1), 0));
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.initialize_draft(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_draft(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_draft(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.reorder_all_draft_teams_by_index(p_draft_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_team uuid;
BEGIN
  IF NOT public.is_app_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = 'insufficient_privilege';
  END IF;
  FOR v_team IN
    SELECT DISTINCT team_id FROM public.draft_picks WHERE draft_id = p_draft_id AND team_id IS NOT NULL
  LOOP
    PERFORM public.reorder_team_positions_by_index(v_team);
  END LOOP;
END;
$$;

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------

-- Turn notification: uses the same pick order as make_draft_pick, and also fires
-- when the draft starts (the first team is on the clock).
CREATE OR REPLACE FUNCTION public.notify_team_turn()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_team_id          uuid;
  v_team_name        text;
  v_season_name      text;
  v_player           record;
  v_supabase_url     text;
  v_service_role_key text;
BEGIN
  IF NEW.status <> 'in_progress' THEN
    RETURN NEW;
  END IF;
  IF OLD.status = 'in_progress'
     AND OLD.current_pick_index = NEW.current_pick_index
     AND OLD.current_round = NEW.current_round THEN
    RETURN NEW;
  END IF;

  v_team_id := public.draft_current_team(NEW.id);
  IF v_team_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT value INTO v_supabase_url FROM public.app_config WHERE key = 'supabase_url';
  SELECT value INTO v_service_role_key FROM public.app_config WHERE key = 'supabase_service_role_key';
  IF v_supabase_url IS NULL OR v_service_role_key IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT name INTO v_team_name FROM public.teams WHERE id = v_team_id;
  SELECT name INTO v_season_name FROM public.seasons WHERE id = NEW.season_id;

  FOR v_player IN
    SELECT DISTINCT tp.player_id
      FROM public.team_players tp
      JOIN public.push_tokens pt ON pt.player_id = tp.player_id AND pt.is_active = true
     WHERE tp.team_id = v_team_id
  LOOP
    PERFORM net.http_post(
      url     := v_supabase_url || '/functions/v1/send-push-notification',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'Authorization', 'Bearer ' || v_service_role_key),
      body    := jsonb_build_object(
        'player_id', v_player.player_id,
        'title', '🔥 Your Turn to Pick!',
        'body', 'It''s ' || v_team_name || '''s turn in the ' || v_season_name || ' draft. Round ' || NEW.current_round || '.',
        'data', jsonb_build_object('type', 'draft_turn', 'draft_id', NEW.id, 'team_id', v_team_id,
                                   'round', NEW.current_round, 'pick_index', NEW.current_pick_index)
      )
    );
  END LOOP;

  RETURN NEW;
END;
$$;

-- Reminders 1 hour and 15 minutes before a scheduled draft, to everyone in it
-- (captains, pool and champion team).
CREATE OR REPLACE FUNCTION public.send_draft_start_reminders()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_draft            record;
  v_player           record;
  v_minutes          integer;
  v_time_text        text;
  v_supabase_url     text;
  v_service_role_key text;
BEGIN
  SELECT value INTO v_supabase_url FROM public.app_config WHERE key = 'supabase_url';
  SELECT value INTO v_service_role_key FROM public.app_config WHERE key = 'supabase_service_role_key';
  IF v_supabase_url IS NULL OR v_service_role_key IS NULL THEN
    RETURN;
  END IF;

  FOR v_draft IN
    SELECT d.id, d.season_id, d.draft_date, s.name AS season_name
      FROM public.drafts d
      JOIN public.seasons s ON s.id = d.season_id
     WHERE d.status IN ('setup', 'scheduled')
       AND d.draft_date IS NOT NULL
       AND d.draft_date >= now()
       AND d.draft_date <= now() + interval '2 hours'
  LOOP
    v_minutes := EXTRACT(EPOCH FROM v_draft.draft_date - now()) / 60;
    IF v_minutes <= 60 AND v_minutes > 45 THEN
      v_time_text := '1 hour';
    ELSIF v_minutes <= 15 AND v_minutes > 0 THEN
      v_time_text := '15 minutes';
    ELSE
      CONTINUE;
    END IF;

    FOR v_player IN
      SELECT DISTINCT dp.player_id, t.name AS team_name
        FROM public.draft_picks dp
        JOIN public.push_tokens pt ON pt.player_id = dp.player_id AND pt.is_active = true
        LEFT JOIN public.teams t ON t.id = dp.team_id
       WHERE dp.draft_id = v_draft.id
    LOOP
      PERFORM net.http_post(
        url     := v_supabase_url || '/functions/v1/send-push-notification',
        headers := jsonb_build_object('Content-Type', 'application/json',
                                      'Authorization', 'Bearer ' || v_service_role_key),
        body    := jsonb_build_object(
          'player_id', v_player.player_id,
          'title', '🏌️ Draft Starting Soon!',
          'body', 'The ' || v_draft.season_name || ' draft starts in ' || v_time_text || '.'
                  || COALESCE(' Your team: ' || v_player.team_name, ''),
          'data', jsonb_build_object('type', 'draft_reminder', 'draft_id', v_draft.id,
                                     'season_id', v_draft.season_id, 'time_until', v_time_text)
        )
      );
    END LOOP;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.send_draft_start_reminders() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Admin checks on the remaining draft/roster RPCs (bodies otherwise unchanged)
-- ---------------------------------------------------------------------------

-- set_active_players sets the draft pool (it deactivates everyone else).
CREATE OR REPLACE FUNCTION public.set_active_players(p_player_ids uuid[])
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_activated_count integer := 0;
BEGIN
  IF NOT public.is_app_admin() THEN
    RETURN json_build_object('success', false, 'error', 'Admin access required');
  END IF;

  -- Deactivate all players first
  UPDATE players SET is_active = false;
  
  -- Activate specified players
  UPDATE players 
  SET is_active = true 
  WHERE id = ANY(p_player_ids);
  
  GET DIAGNOSTICS v_activated_count = ROW_COUNT;
  
  RETURN json_build_object(
    'success', true,
    'activated_count', v_activated_count
  );
EXCEPTION
  WHEN OTHERS THEN
    RETURN json_build_object(
      'success', false,
      'error', SQLERRM
    );
END;
$function$;

-- Reorders a roster's positions. Callers with no signed-in user (jobs, other
-- definer functions run by the system) are still allowed.
CREATE OR REPLACE FUNCTION public.reorder_team_positions_by_index(p_team_id uuid, p_season_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_player RECORD;
  v_position INTEGER := 1;
  v_updated_count INTEGER := 0;
  v_temp_offset INTEGER := 1000;
  v_team_exists BOOLEAN := FALSE;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_app_admin() THEN
    RETURN json_build_object('success', false, 'error', 'Admin access required', 'team_id', p_team_id);
  END IF;

  -- Validate team exists and optionally check season
  IF p_season_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM teams 
      WHERE id = p_team_id AND season_id = p_season_id
    ) INTO v_team_exists;
    
    IF NOT v_team_exists THEN
      RETURN json_build_object(
        'success', false,
        'error', 'Team not found in specified season',
        'team_id', p_team_id,
        'season_id', p_season_id
      );
    END IF;
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM teams WHERE id = p_team_id
    ) INTO v_team_exists;
    
    IF NOT v_team_exists THEN
      RETURN json_build_object(
        'success', false,
        'error', 'Team not found',
        'team_id', p_team_id
      );
    END IF;
  END IF;

  -- Log start of operation
  RAISE NOTICE 'Starting reorder for team: %, season: %', p_team_id, p_season_id;

  -- First, move all players to temporary positions to avoid constraint conflicts
  -- This prevents unique constraint violations during reordering
  UPDATE team_players 
  SET position = position + v_temp_offset
  WHERE team_id = p_team_id;

  GET DIAGNOSTICS v_updated_count = ROW_COUNT;
  RAISE NOTICE 'Moved % players to temporary positions', v_updated_count;

  -- Reset position counter
  v_position := 1;
  v_updated_count := 0;

  -- Get all players for this team ordered by handicap index (ascending = better golfers first)
  FOR v_player IN
    SELECT tp.id, tp.player_id, p.name, p.index
    FROM team_players tp
    JOIN players p ON tp.player_id = p.id
    WHERE tp.team_id = p_team_id
    ORDER BY 
      COALESCE(p.index, 999) ASC,  -- Handle null indexes by putting them last
      p.name ASC,                  -- Tie-breaker by name
      p.id ASC                     -- Final tie-breaker by ID
  LOOP
    -- Update position based on handicap index order
    UPDATE team_players
    SET position = v_position
    WHERE id = v_player.id;
    
    RAISE NOTICE 'Updated player % (%) to position %', v_player.name, v_player.index, v_position;
    
    v_position := v_position + 1;
    v_updated_count := v_updated_count + 1;
  END LOOP;

  RAISE NOTICE 'Completed reorder: % players updated', v_updated_count;

  RETURN json_build_object(
    'success', true,
    'updated_count', v_updated_count,
    'message', format('Team positions reordered successfully. Updated %s players.', v_updated_count),
    'team_id', p_team_id
  );

EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error in reorder_team_positions_by_index: %', SQLERRM;
    RETURN json_build_object(
      'success', false,
      'error', SQLERRM,
      'team_id', p_team_id,
      'sqlstate', SQLSTATE
    );
END;
$function$;

-- Shuffle draft order and name teams after their captains, before the draft
-- starts. The champion team (drafts.champion_team_id) stays last.
CREATE OR REPLACE FUNCTION public.randomize_team_order(p_season_id uuid)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_draft public.drafts;
  v_count integer;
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

  WITH shuffled AS (
    SELECT t.id,
           row_number() OVER (ORDER BY random()) AS pos,
           COALESCE(NULLIF(regexp_replace(trim(p.name), '^.*\s', ''), ''), NULLIF(trim(p.name), '')) AS captain_last_name
      FROM public.teams t
      LEFT JOIN public.draft_picks dp
        ON dp.draft_id = v_draft.id AND dp.team_id = t.id AND dp.position_bucket = 1
      LEFT JOIN public.players p ON p.id = dp.player_id
     WHERE t.season_id = p_season_id
       AND t.id IS DISTINCT FROM v_draft.champion_team_id
  )
  UPDATE public.teams t
     SET name       = COALESCE(s.captain_last_name, 'Captain TBD'),
         created_at = now() + make_interval(secs => s.pos)
    FROM shuffled s
   WHERE t.id = s.id;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_draft.champion_team_id IS NOT NULL THEN
    UPDATE public.teams SET created_at = now() + make_interval(secs => v_count + 1)
     WHERE id = v_draft.champion_team_id;
  END IF;

  RETURN json_build_object('success', true, 'team_count', v_count);
EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Signed-out callers get nothing (matches the earlier anon hardening).
REVOKE ALL ON FUNCTION public.draft_order_team_ids(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.draft_current_team(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.undo_last_pick(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_draft(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.make_draft_pick(uuid, uuid, uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.schedule_draft(uuid, integer, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.schedule_draft_with_champion(uuid, integer, timestamptz, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.initialize_draft(uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.close_draft(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.randomize_team_order(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_active_players(uuid[]) FROM PUBLIC, anon;

-- ---------------------------------------------------------------------------
-- Draft Guide "Refresh Data" keeps season-end indexes
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.refresh_player_season_recap(p_season_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Refuse to rebuild an IMPORTED season: no completed matches to rebuild from,
  -- but recap rows already exist (the tell-tale of a CSV-imported historical
  -- season). Rebuilding here would zero out the imported data.
  IF NOT EXISTS (
        SELECT 1 FROM public.matches m
         WHERE m.season_id = p_season_id
           AND m.status = 'completed'
      )
     AND EXISTS (
        SELECT 1 FROM public.player_season_recap r
         WHERE r.season_id = p_season_id
      )
  THEN
    RAISE EXCEPTION
      'This season has no completed matches — its recap was imported and refreshing would overwrite it. Re-import the season''s CSV instead.'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Live / new seasons: delegate to the original implementation (which still
  -- enforces its own admin-only check).
  PERFORM public.refresh_player_season_recap_impl(p_season_id);

  -- A finalized season keeps its fixed season-end index (#191) as the recap's
  -- ending index; the rebuild above would otherwise put today's index there.
  UPDATE public.player_season_recap r
     SET ending_index = h.index_value
    FROM public.player_index_history h
   WHERE r.season_id = p_season_id
     AND h.season_id = p_season_id
     AND h.player_id = r.player_id
     AND h.source = 'season_end';
END;
$function$;
