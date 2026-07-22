-- =============================================================================
-- Tournament draft: free bucket choice.
--
-- Change from "round 1 draws from bucket A, round 2 from B, round 3 from C"
-- (a fixed bucket per round) to: on each of a captain's three turns they may
-- pick from ANY bucket they haven't drafted from yet. Over three picks each
-- team still ends with one player from each of A/B/C -- they just choose the
-- order.
--
--   * Pick slots no longer carry a bucket up front; the bucket is recorded when
--     the pick is made (from the drafted player's bucket).
--   * make_tournament_draft_pick drops the "must match this round's bucket"
--     rule and adds "your team hasn't already used this bucket".
--   * on_the_clock now exposes available_buckets (A/B/C minus the team's used).
-- =============================================================================

ALTER TABLE public.tournament_draft_picks ALTER COLUMN bucket DROP NOT NULL;


-- ── Regenerate pick slots without a fixed bucket (snake order only) ───────────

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
    FOR v_i IN 1..v_team_count LOOP
      v_team_id := CASE WHEN v_round % 2 = 0
                        THEN v_team_ids[v_team_count - v_i + 1]
                        ELSE v_team_ids[v_i]
                   END;
      v_pick_num := v_pick_num + 1;
      -- bucket left NULL; set when the pick is actually made.
      INSERT INTO public.tournament_draft_picks (draft_id, pick_number, round_number, team_id)
      VALUES (p_draft_id, v_pick_num, v_round, v_team_id);
    END LOOP;
  END LOOP;
END;
$$;


-- ── make_tournament_draft_pick: free bucket, one per bucket per team ──────────
-- Drop first: the original (20260706) definition used a different second
-- parameter name (p_player_id), and CREATE OR REPLACE can't rename params.

DROP FUNCTION IF EXISTS public.make_tournament_draft_pick(uuid, uuid);

CREATE OR REPLACE FUNCTION public.make_tournament_draft_pick(
  p_draft_id        uuid,
  p_draft_player_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_pid uuid;
  v_is_admin   boolean := false;
  v_draft      record;
  v_pick       record;
  v_captain    uuid;
  v_tournament uuid;
  v_pool       record;
BEGIN
  SELECT player_id INTO v_caller_pid
    FROM public.player_auth_mappings WHERE auth_user_id = auth.uid() LIMIT 1;
  IF v_caller_pid IS NOT NULL THEN
    SELECT public.is_admin(v_caller_pid) INTO v_is_admin;
  END IF;

  SELECT * INTO v_draft FROM public.tournament_drafts WHERE id = p_draft_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Draft not found'; END IF;
  IF v_draft.status <> 'active' THEN RAISE EXCEPTION 'Draft is not active'; END IF;

  SELECT * INTO v_pick FROM public.tournament_draft_picks
   WHERE draft_id = p_draft_id AND pick_number = v_draft.current_pick_number;
  IF NOT FOUND THEN RAISE EXCEPTION 'No pick slot for current pick number'; END IF;

  SELECT player_id INTO v_captain
    FROM public.tournament_draft_players
   WHERE draft_id = p_draft_id AND team_id = v_pick.team_id AND bucket = 'captain';
  IF NOT v_is_admin AND v_caller_pid IS DISTINCT FROM v_captain THEN
    RAISE EXCEPTION 'It is not your turn to pick';
  END IF;

  SELECT * INTO v_pool FROM public.tournament_draft_players
   WHERE id = p_draft_player_id AND draft_id = p_draft_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Player not in this draft'; END IF;
  IF v_pool.is_picked THEN RAISE EXCEPTION 'Player already drafted'; END IF;
  IF v_pool.bucket = 'captain' THEN RAISE EXCEPTION 'Captains are not draftable'; END IF;

  -- Free bucket choice: any bucket, but not one this team already drafted from.
  IF EXISTS (
    SELECT 1 FROM public.tournament_draft_picks pk
     WHERE pk.draft_id = p_draft_id AND pk.team_id = v_pick.team_id
       AND pk.bucket = v_pool.bucket AND pk.draft_player_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Your team has already drafted from bucket %', v_pool.bucket;
  END IF;

  SELECT tournament_id INTO v_tournament FROM public.tournament_drafts WHERE id = p_draft_id;

  UPDATE public.tournament_draft_players SET is_picked = true WHERE id = v_pool.id;

  UPDATE public.tournament_draft_picks
     SET player_id = v_pool.player_id, draft_player_id = v_pool.id,
         bucket = v_pool.bucket, is_ghost = v_pool.is_ghost, picked_at = now()
   WHERE id = v_pick.id;

  IF v_pool.is_ghost THEN
    IF v_pool.ghost_player_id IS NOT NULL THEN
      UPDATE public.tournament_players
         SET ghost_for_team_id = v_pick.team_id
       WHERE tournament_id = v_tournament AND player_id = v_pool.ghost_player_id;
    END IF;
  ELSE
    INSERT INTO public.tournament_players (tournament_id, player_id, team_id, index_override, position, is_active)
    VALUES (v_tournament, v_pool.player_id, v_pick.team_id, v_pool.player_index, v_pick.round_number + 1, true);
  END IF;

  IF v_draft.current_pick_number >= (SELECT MAX(pick_number) FROM public.tournament_draft_picks WHERE draft_id = p_draft_id) THEN
    UPDATE public.tournament_drafts SET status = 'complete', updated_at = now() WHERE id = p_draft_id;
  ELSE
    UPDATE public.tournament_drafts SET current_pick_number = current_pick_number + 1, updated_at = now() WHERE id = p_draft_id;
  END IF;

  RETURN jsonb_build_object('success', true, 'pick_number', v_draft.current_pick_number, 'was_ghost', v_pool.is_ghost);
END;
$$;

GRANT EXECUTE ON FUNCTION public.make_tournament_draft_pick(uuid, uuid) TO authenticated;


-- ── get_tournament_draft_state: on_the_clock exposes available_buckets ───────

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
  IF NOT FOUND THEN RETURN jsonb_build_object('exists', false); END IF;

  RETURN jsonb_build_object(
    'exists', true,
    'draft_id', v_draft.id,
    'status', v_draft.status,
    'team_count', v_draft.team_count,
    'current_pick_number', v_draft.current_pick_number,
    'draft_order', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'position', dp.pick_number, 'team_id', dp.team_id,
               'team_name', tt.name, 'captain_name', cp.name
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
               'pick_number', dp.pick_number, 'round_number', dp.round_number,
               'team_id', dp.team_id,
               'captain_player_id', (SELECT player_id FROM public.tournament_draft_players
                                      WHERE draft_id = v_draft.id AND team_id = dp.team_id AND bucket = 'captain'),
               'available_buckets', (
                 SELECT COALESCE(jsonb_agg(b ORDER BY b), '[]'::jsonb)
                   FROM unnest(ARRAY['A','B','C']) b
                  WHERE b NOT IN (
                    SELECT pk.bucket FROM public.tournament_draft_picks pk
                     WHERE pk.draft_id = v_draft.id AND pk.team_id = dp.team_id
                       AND pk.draft_player_id IS NOT NULL AND pk.bucket IS NOT NULL
                  )
               )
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
               'draft_player_id', dpl.id, 'player_id', dpl.player_id, 'is_ghost', dpl.is_ghost,
               'name', CASE WHEN dpl.is_ghost
                            THEN 'Ghost' || COALESCE(' (' || gp.name || ')', '')
                            ELSE p.name END,
               'bucket', dpl.bucket, 'index', dpl.player_index
             ) ORDER BY dpl.bucket, dpl.is_ghost, dpl.player_index ASC NULLS LAST), '[]'::jsonb)
        FROM public.tournament_draft_players dpl
        LEFT JOIN public.players p  ON p.id = dpl.player_id
        LEFT JOIN public.players gp ON gp.id = dpl.ghost_player_id
       WHERE dpl.draft_id = v_draft.id AND dpl.bucket <> 'captain' AND dpl.is_picked = false
    ),
    'ghosts', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'draft_player_id', dpl.id, 'bucket', dpl.bucket, 'is_picked', dpl.is_picked,
               'ghost_player_id', dpl.ghost_player_id, 'ghost_player_name', gp.name,
               'team_id', pk.team_id, 'team_name', tt.name
             ) ORDER BY dpl.bucket), '[]'::jsonb)
        FROM public.tournament_draft_players dpl
        LEFT JOIN public.players gp ON gp.id = dpl.ghost_player_id
        LEFT JOIN public.tournament_draft_picks pk ON pk.draft_id = dpl.draft_id AND pk.draft_player_id = dpl.id
        LEFT JOIN public.tournament_teams tt ON tt.id = pk.team_id
       WHERE dpl.draft_id = v_draft.id AND dpl.is_ghost = true
    ),
    'picks', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'pick_number', dp.pick_number, 'round_number', dp.round_number, 'bucket', dp.bucket,
               'team_id', dp.team_id, 'player_id', dp.player_id, 'is_ghost', dp.is_ghost,
               'player_name', CASE WHEN dp.is_ghost THEN 'Ghost' ELSE p.name END
             ) ORDER BY dp.pick_number), '[]'::jsonb)
        FROM public.tournament_draft_picks dp LEFT JOIN public.players p ON p.id = dp.player_id
       WHERE dp.draft_id = v_draft.id
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_tournament_draft_state(uuid) TO authenticated;
