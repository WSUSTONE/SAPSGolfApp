-- =============================================================================
-- Tournament draft (4-person teams, captain-driven, bucketed snake draft)
--
-- Flow (per the SAPS mid-year draft tournament):
--   * Admin flags a tournament as a draft (tournaments.uses_draft) and
--     finalizes the signup field to a multiple of 4.
--   * schedule_tournament_draft: the lowest-index quarter of the field become
--     captains (one per team, position 1). The remaining players split by
--     index into 3 tiers -- buckets A/B/C. Team order is randomized, then a
--     snake pick order is generated over 3 rounds (round 1 draws from bucket A,
--     round 2 from B, round 3 from C).
--   * make_tournament_draft_pick: the captain whose turn it is (or an admin)
--     picks one still-available player from the current round's bucket. Each
--     pick writes a tournament_players row (position = round + 1).
--   * When the last pick is made the draft is complete and tournament_players
--     is fully populated.
--
-- Parallel to the season/league draft on purpose -- it writes to the
-- tournament_* tables and does not touch the league draft engine. A future
-- unified app can consolidate the two.
-- =============================================================================


-- ── 1. Tournament flag ────────────────────────────────────────────────────────

ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS uses_draft boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.tournaments.uses_draft IS
  'When true, teams are formed by a captain-driven bucketed draft rather than '
  'manual/auto team building. Drives the tailored draft admin setup.';


-- ── 2. Draft tables ───────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.tournament_drafts (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id       uuid NOT NULL UNIQUE REFERENCES public.tournaments(id) ON DELETE CASCADE,
  status              text NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'complete')),
  team_count          integer NOT NULL,
  current_pick_number integer NOT NULL DEFAULT 1,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- The full player pool for a draft, tagged by bucket. Captains carry their
-- assigned team_id; A/B/C players are the pickable pools.
CREATE TABLE IF NOT EXISTS public.tournament_draft_players (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id      uuid NOT NULL REFERENCES public.tournament_drafts(id) ON DELETE CASCADE,
  player_id     uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  bucket        text NOT NULL CHECK (bucket IN ('captain', 'A', 'B', 'C')),
  team_id       uuid REFERENCES public.tournament_teams(id) ON DELETE SET NULL, -- captains only
  player_index  numeric,
  is_picked     boolean NOT NULL DEFAULT false,
  UNIQUE (draft_id, player_id)
);

-- One row per pick slot, generated up front in snake order. player_id is NULL
-- until the pick is made.
CREATE TABLE IF NOT EXISTS public.tournament_draft_picks (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id      uuid NOT NULL REFERENCES public.tournament_drafts(id) ON DELETE CASCADE,
  pick_number   integer NOT NULL,
  round_number  integer NOT NULL,
  bucket        text NOT NULL CHECK (bucket IN ('A', 'B', 'C')),
  team_id       uuid NOT NULL REFERENCES public.tournament_teams(id) ON DELETE CASCADE,
  player_id     uuid REFERENCES public.players(id) ON DELETE SET NULL,
  picked_at     timestamptz,
  UNIQUE (draft_id, pick_number)
);

CREATE INDEX IF NOT EXISTS idx_tournament_draft_players_draft ON public.tournament_draft_players(draft_id);
CREATE INDEX IF NOT EXISTS idx_tournament_draft_picks_draft ON public.tournament_draft_picks(draft_id, pick_number);

ALTER TABLE public.tournament_drafts        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_draft_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_draft_picks   ENABLE ROW LEVEL SECURITY;

-- Readable by any authenticated user (captains + spectators watch the board).
DROP POLICY IF EXISTS tournament_drafts_read ON public.tournament_drafts;
CREATE POLICY tournament_drafts_read ON public.tournament_drafts FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS tournament_draft_players_read ON public.tournament_draft_players;
CREATE POLICY tournament_draft_players_read ON public.tournament_draft_players FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS tournament_draft_picks_read ON public.tournament_draft_picks;
CREATE POLICY tournament_draft_picks_read ON public.tournament_draft_picks FOR SELECT TO authenticated USING (true);
-- Writes go only through the SECURITY DEFINER RPCs below (no client write policy).


-- ── 3. schedule_tournament_draft ──────────────────────────────────────────────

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
  v_team_ids    uuid[];   -- randomized team order (index 1..team_count)
  v_team_id     uuid;
  v_pick_num    integer := 0;
  v_round       integer;
  v_bucket      text;
  v_i           integer;
BEGIN
  -- Admin gate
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

  -- Active signups (excludes withdrawn), ordered by index (lowest first).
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

  INSERT INTO public.tournament_drafts (tournament_id, team_count)
  VALUES (p_tournament_id, v_team_count)
  RETURNING id INTO v_draft_id;

  -- Captains = lowest v_team_count by index. Create a team + captain
  -- tournament_players row (position 1) for each.
  v_team_ids := ARRAY[]::uuid[];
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

    v_team_ids := v_team_ids || v_team_id;
  END LOOP;

  -- Remaining players split by index into buckets A/B/C (each v_team_count big).
  FOR v_rec IN SELECT player_id, idx, rnk FROM _pool WHERE rnk > v_team_count ORDER BY rnk
  LOOP
    v_rank := v_rec.rnk - v_team_count;  -- 1..(3*team_count)
    v_bucket := CASE
      WHEN v_rank <= v_team_count     THEN 'A'
      WHEN v_rank <= v_team_count * 2 THEN 'B'
      ELSE 'C'
    END;
    INSERT INTO public.tournament_draft_players (draft_id, player_id, bucket, player_index)
    VALUES (v_draft_id, v_rec.player_id, v_bucket, v_rec.idx);
  END LOOP;

  -- Randomize captain/team order for the snake.
  SELECT array_agg(t ORDER BY random()) INTO v_team_ids FROM unnest(v_team_ids) AS t;

  -- Generate pick slots: round 1 -> bucket A (forward), round 2 -> B (reverse),
  -- round 3 -> C (forward). Snake.
  FOR v_round IN 1..3 LOOP
    v_bucket := CASE v_round WHEN 1 THEN 'A' WHEN 2 THEN 'B' ELSE 'C' END;
    FOR v_i IN 1..v_team_count LOOP
      -- Even rounds run the order in reverse (snake).
      v_team_id := CASE WHEN v_round % 2 = 0
                        THEN v_team_ids[v_team_count - v_i + 1]
                        ELSE v_team_ids[v_i]
                   END;
      v_pick_num := v_pick_num + 1;
      INSERT INTO public.tournament_draft_picks (draft_id, pick_number, round_number, bucket, team_id)
      VALUES (v_draft_id, v_pick_num, v_round, v_bucket, v_team_id);
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'draft_id', v_draft_id,
    'team_count', v_team_count,
    'total_picks', v_pick_num
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.schedule_tournament_draft(uuid) TO authenticated;


-- ── 4. make_tournament_draft_pick ─────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.make_tournament_draft_pick(
  p_draft_id  uuid,
  p_player_id uuid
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
BEGIN
  SELECT player_id INTO v_caller_pid
    FROM public.player_auth_mappings WHERE auth_user_id = auth.uid() LIMIT 1;
  IF v_caller_pid IS NOT NULL THEN
    SELECT public.is_admin(v_caller_pid) INTO v_is_admin;
  END IF;

  SELECT * INTO v_draft FROM public.tournament_drafts WHERE id = p_draft_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Draft not found';
  END IF;
  IF v_draft.status = 'complete' THEN
    RAISE EXCEPTION 'Draft is already complete';
  END IF;

  -- The current pick slot.
  SELECT * INTO v_pick
    FROM public.tournament_draft_picks
   WHERE draft_id = p_draft_id AND pick_number = v_draft.current_pick_number;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No pick slot for current pick number';
  END IF;

  -- Only the captain of the team on the clock (or an admin) may pick.
  SELECT player_id INTO v_captain
    FROM public.tournament_draft_players
   WHERE draft_id = p_draft_id AND team_id = v_pick.team_id AND bucket = 'captain';
  IF NOT v_is_admin AND v_caller_pid IS DISTINCT FROM v_captain THEN
    RAISE EXCEPTION 'It is not your turn to pick';
  END IF;

  -- The picked player must be available in the current round's bucket.
  IF NOT EXISTS (
    SELECT 1 FROM public.tournament_draft_players
     WHERE draft_id = p_draft_id AND player_id = p_player_id
       AND bucket = v_pick.bucket AND is_picked = false
  ) THEN
    RAISE EXCEPTION 'Player is not available in the current bucket (%).', v_pick.bucket;
  END IF;

  SELECT tournament_id INTO v_tournament FROM public.tournament_drafts WHERE id = p_draft_id;

  -- Record the pick.
  UPDATE public.tournament_draft_picks
     SET player_id = p_player_id, picked_at = now()
   WHERE id = v_pick.id;

  UPDATE public.tournament_draft_players
     SET is_picked = true
   WHERE draft_id = p_draft_id AND player_id = p_player_id;

  -- Position: captains are 1; round 1 -> 2, round 2 -> 3, round 3 -> 4.
  INSERT INTO public.tournament_players (tournament_id, player_id, team_id, index_override, position, is_active)
  SELECT v_tournament, p_player_id, v_pick.team_id, dp.player_index, v_pick.round_number + 1, true
    FROM public.tournament_draft_players dp
   WHERE dp.draft_id = p_draft_id AND dp.player_id = p_player_id;

  -- Advance / complete.
  IF v_draft.current_pick_number >= (SELECT MAX(pick_number) FROM public.tournament_draft_picks WHERE draft_id = p_draft_id) THEN
    UPDATE public.tournament_drafts SET status = 'complete', updated_at = now() WHERE id = p_draft_id;
  ELSE
    UPDATE public.tournament_drafts SET current_pick_number = current_pick_number + 1, updated_at = now() WHERE id = p_draft_id;
  END IF;

  RETURN jsonb_build_object('success', true, 'pick_number', v_draft.current_pick_number);
END;
$$;

GRANT EXECUTE ON FUNCTION public.make_tournament_draft_pick(uuid, uuid) TO authenticated;


-- ── 5. get_tournament_draft_state ─────────────────────────────────────────────
-- One call returning everything the draft board needs.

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
    'on_the_clock', (
      SELECT jsonb_build_object(
               'pick_number', dp.pick_number,
               'round_number', dp.round_number,
               'bucket', dp.bucket,
               'team_id', dp.team_id,
               'captain_player_id', (SELECT player_id FROM public.tournament_draft_players
                                      WHERE draft_id = v_draft.id AND team_id = dp.team_id AND bucket = 'captain')
             )
        FROM public.tournament_draft_picks dp
       WHERE dp.draft_id = v_draft.id AND dp.pick_number = v_draft.current_pick_number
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
               'team_id', dp.team_id, 'player_id', dp.player_id,
               'player_name', p.name
             ) ORDER BY dp.pick_number), '[]'::jsonb)
        FROM public.tournament_draft_picks dp LEFT JOIN public.players p ON p.id = dp.player_id
       WHERE dp.draft_id = v_draft.id
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_tournament_draft_state(uuid) TO authenticated;
