-- =============================================================================
-- Tournament draft: add a 'setup' phase so the captain order can be randomized
-- (and re-rolled) before picking begins.
--
--   schedule_tournament_draft      -> creates teams/captains/buckets + a random
--                                     order, status = 'setup' (no picks yet).
--   randomize_tournament_draft_order-> re-roll the captain order (setup only).
--   start_tournament_draft         -> lock the order, status = 'active'.
--   make_tournament_draft_pick     -> unchanged; only works when 'active'.
--
-- The captain order lives in the round-1 pick slots (pick_number order), so no
-- new column is needed -- regenerating the slots reshuffles the order.
-- =============================================================================


-- ── Status: add 'setup', make it the default ─────────────────────────────────

ALTER TABLE public.tournament_drafts DROP CONSTRAINT IF EXISTS tournament_drafts_status_check;
ALTER TABLE public.tournament_drafts
  ADD CONSTRAINT tournament_drafts_status_check CHECK (status IN ('setup', 'active', 'complete'));
ALTER TABLE public.tournament_drafts ALTER COLUMN status SET DEFAULT 'setup';


-- ── Internal helper: (re)generate the snake pick slots with a fresh order ─────
-- Not granted to clients; only called from the SECURITY DEFINER RPCs below.

CREATE OR REPLACE FUNCTION public._regen_tournament_draft_picks(p_draft_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_team_ids   uuid[];
  v_team_count integer;
  v_round      integer;
  v_bucket     text;
  v_i          integer;
  v_pick_num   integer := 0;
  v_team_id    uuid;
BEGIN
  DELETE FROM public.tournament_draft_picks WHERE draft_id = p_draft_id;

  SELECT array_agg(team_id ORDER BY random())
    INTO v_team_ids
    FROM public.tournament_draft_players
   WHERE draft_id = p_draft_id AND bucket = 'captain';

  v_team_count := COALESCE(array_length(v_team_ids, 1), 0);

  FOR v_round IN 1..3 LOOP
    v_bucket := CASE v_round WHEN 1 THEN 'A' WHEN 2 THEN 'B' ELSE 'C' END;
    FOR v_i IN 1..v_team_count LOOP
      v_team_id := CASE WHEN v_round % 2 = 0
                        THEN v_team_ids[v_team_count - v_i + 1]
                        ELSE v_team_ids[v_i]
                   END;
      v_pick_num := v_pick_num + 1;
      INSERT INTO public.tournament_draft_picks (draft_id, pick_number, round_number, bucket, team_id)
      VALUES (p_draft_id, v_pick_num, v_round, v_bucket, v_team_id);
    END LOOP;
  END LOOP;
END;
$$;


-- ── schedule_tournament_draft: now creates a 'setup' draft ────────────────────

CREATE OR REPLACE FUNCTION public.schedule_tournament_draft(p_tournament_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin    boolean;
  v_count       integer;
  v_team_count  integer;
  v_draft_id    uuid;
  v_rec         record;
  v_rank        integer;
  v_team_id     uuid;
  v_bucket      text;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF EXISTS (SELECT 1 FROM public.tournament_drafts WHERE tournament_id = p_tournament_id) THEN
    RAISE EXCEPTION 'A draft already exists for this tournament';
  END IF;

  CREATE TEMP TABLE _pool ON COMMIT DROP AS
    SELECT ts.player_id,
           COALESCE(p.index, p.handicap_index) AS idx,
           ROW_NUMBER() OVER (ORDER BY COALESCE(p.index, p.handicap_index) ASC NULLS LAST, ts.signed_up_at ASC) AS rnk
      FROM public.tournament_signups ts
      JOIN public.players p ON p.id = ts.player_id
     WHERE ts.tournament_id = p_tournament_id
       AND ts.withdrawn_at IS NULL;

  SELECT COUNT(*) INTO v_count FROM _pool;
  IF v_count = 0 THEN
    RAISE EXCEPTION 'No signups to draft';
  END IF;
  IF v_count % 4 <> 0 THEN
    RAISE EXCEPTION 'Signup count (%) must be a multiple of 4 - finalize the field first', v_count;
  END IF;
  v_team_count := v_count / 4;

  INSERT INTO public.tournament_drafts (tournament_id, team_count, status)
  VALUES (p_tournament_id, v_team_count, 'setup')
  RETURNING id INTO v_draft_id;

  -- Captains = lowest quarter by index.
  FOR v_rec IN SELECT pl.player_id, pl.idx, pl.rnk, p.name
                 FROM _pool pl JOIN public.players p ON p.id = pl.player_id
                WHERE pl.rnk <= v_team_count
                ORDER BY pl.rnk
  LOOP
    INSERT INTO public.tournament_teams (tournament_id, name, position)
    VALUES (p_tournament_id, v_rec.name, v_rec.rnk)
    RETURNING id INTO v_team_id;

    INSERT INTO public.tournament_players (tournament_id, player_id, team_id, index_override, position, is_active)
    VALUES (p_tournament_id, v_rec.player_id, v_team_id, v_rec.idx, 1, true);

    INSERT INTO public.tournament_draft_players (draft_id, player_id, bucket, team_id, player_index)
    VALUES (v_draft_id, v_rec.player_id, 'captain', v_team_id, v_rec.idx);
  END LOOP;

  -- Remaining players -> buckets A/B/C by index.
  FOR v_rec IN SELECT player_id, idx, rnk FROM _pool WHERE rnk > v_team_count ORDER BY rnk
  LOOP
    v_rank := v_rec.rnk - v_team_count;
    v_bucket := CASE
      WHEN v_rank <= v_team_count     THEN 'A'
      WHEN v_rank <= v_team_count * 2 THEN 'B'
      ELSE 'C'
    END;
    INSERT INTO public.tournament_draft_players (draft_id, player_id, bucket, player_index)
    VALUES (v_draft_id, v_rec.player_id, v_bucket, v_rec.idx);
  END LOOP;

  -- Initial randomized order + pick slots.
  PERFORM public._regen_tournament_draft_picks(v_draft_id);

  RETURN jsonb_build_object('success', true, 'draft_id', v_draft_id, 'team_count', v_team_count, 'status', 'setup');
END;
$$;

GRANT EXECUTE ON FUNCTION public.schedule_tournament_draft(uuid) TO authenticated;


-- ── randomize_tournament_draft_order (setup only) ─────────────────────────────

CREATE OR REPLACE FUNCTION public.randomize_tournament_draft_order(p_draft_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_status   text;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT status INTO v_status FROM public.tournament_drafts WHERE id = p_draft_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Draft not found';
  END IF;
  IF v_status <> 'setup' THEN
    RAISE EXCEPTION 'Order can only be randomized before the draft starts';
  END IF;

  PERFORM public._regen_tournament_draft_picks(p_draft_id);
  UPDATE public.tournament_drafts SET updated_at = now() WHERE id = p_draft_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.randomize_tournament_draft_order(uuid) TO authenticated;


-- ── start_tournament_draft: setup -> active ───────────────────────────────────

CREATE OR REPLACE FUNCTION public.start_tournament_draft(p_draft_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_status   text;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT status INTO v_status FROM public.tournament_drafts WHERE id = p_draft_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Draft not found';
  END IF;
  IF v_status <> 'setup' THEN
    RAISE EXCEPTION 'Draft has already started';
  END IF;

  UPDATE public.tournament_drafts
     SET status = 'active', current_pick_number = 1, updated_at = now()
   WHERE id = p_draft_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.start_tournament_draft(uuid) TO authenticated;


-- ── get_tournament_draft_state: expose the captain order (round-1 slots) ──────

CREATE OR REPLACE FUNCTION public.get_tournament_draft_state(p_tournament_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_draft record;
BEGIN
  SELECT * INTO v_draft FROM public.tournament_drafts WHERE tournament_id = p_tournament_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('exists', false);
  END IF;

  RETURN jsonb_build_object(
    'exists', true,
    'draft_id', v_draft.id,
    'status', v_draft.status,
    'team_count', v_draft.team_count,
    'current_pick_number', v_draft.current_pick_number,
    -- Captain draft order = round-1 pick slots in pick_number order.
    'draft_order', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'position', dp.pick_number,
               'team_id', dp.team_id,
               'team_name', tt.name,
               'captain_name', cp.name
             ) ORDER BY dp.pick_number), '[]'::jsonb)
        FROM public.tournament_draft_picks dp
        JOIN public.tournament_teams tt ON tt.id = dp.team_id
        LEFT JOIN public.tournament_draft_players cap
               ON cap.draft_id = dp.draft_id AND cap.team_id = dp.team_id AND cap.bucket = 'captain'
        LEFT JOIN public.players cp ON cp.id = cap.player_id
       WHERE dp.draft_id = v_draft.id AND dp.round_number = 1
    ),
    'on_the_clock', (
      SELECT jsonb_build_object(
               'pick_number', dp.pick_number, 'round_number', dp.round_number, 'bucket', dp.bucket,
               'team_id', dp.team_id,
               'captain_player_id', (SELECT player_id FROM public.tournament_draft_players
                                      WHERE draft_id = v_draft.id AND team_id = dp.team_id AND bucket = 'captain')
             )
        FROM public.tournament_draft_picks dp
       WHERE dp.draft_id = v_draft.id AND dp.pick_number = v_draft.current_pick_number
         AND v_draft.status = 'active'
    ),
    'teams', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'team_id', tt.id, 'team_name', tt.name, 'position', tt.position,
               'captain_player_id', cap.player_id, 'captain_name', cp.name
             ) ORDER BY tt.position), '[]'::jsonb)
        FROM public.tournament_teams tt
        LEFT JOIN public.tournament_draft_players cap
               ON cap.draft_id = v_draft.id AND cap.team_id = tt.id AND cap.bucket = 'captain'
        LEFT JOIN public.players cp ON cp.id = cap.player_id
       WHERE tt.tournament_id = p_tournament_id
    ),
    'available', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'player_id', dpl.player_id, 'name', p.name, 'bucket', dpl.bucket, 'index', dpl.player_index
             ) ORDER BY dpl.bucket, dpl.player_index ASC NULLS LAST), '[]'::jsonb)
        FROM public.tournament_draft_players dpl JOIN public.players p ON p.id = dpl.player_id
       WHERE dpl.draft_id = v_draft.id AND dpl.bucket <> 'captain' AND dpl.is_picked = false
    ),
    'picks', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'pick_number', dp.pick_number, 'round_number', dp.round_number, 'bucket', dp.bucket,
               'team_id', dp.team_id, 'player_id', dp.player_id, 'player_name', p.name
             ) ORDER BY dp.pick_number), '[]'::jsonb)
        FROM public.tournament_draft_picks dp LEFT JOIN public.players p ON p.id = dp.player_id
       WHERE dp.draft_id = v_draft.id
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_tournament_draft_state(uuid) TO authenticated;
