-- =============================================================================
-- Tournament draft: ghost players (relax the multiple-of-4 requirement).
--
-- When the signup field isn't a multiple of 4, round the team count UP and fill
-- the shortfall with "ghost" slots (1-3). A ghost is drafted like a player, but
-- its score is a designated REAL player's score used twice -- exactly the
-- existing best-ball ghost mechanism (tournament_players.ghost_for_team_id).
--
--   * Admin chooses which bucket(s) get a ghost at setup (one ghost per bucket).
--   * A captain can draft the "Ghost" entry in that bucket.
--   * The ghost's designated player can be set anytime (before the draft, or
--     later in the year). Setting it links that player's score to the drafting
--     team via ghost_for_team_id.
--
-- The pick RPC (make_tournament_draft_pick) and get_tournament_draft_state are
-- defined in 20260709 (free-bucket) so nothing here overrides them -- run 09
-- after this file. This migration owns: ghost schema, the ghost-aware
-- schedule_tournament_draft, and set_tournament_draft_ghost.
-- =============================================================================


-- ── 1. Schema: ghost columns ──────────────────────────────────────────────────

ALTER TABLE public.tournament_draft_players ALTER COLUMN player_id DROP NOT NULL;
ALTER TABLE public.tournament_draft_players
  ADD COLUMN IF NOT EXISTS is_ghost boolean NOT NULL DEFAULT false;
ALTER TABLE public.tournament_draft_players
  ADD COLUMN IF NOT EXISTS ghost_player_id uuid REFERENCES public.players(id) ON DELETE SET NULL;

ALTER TABLE public.tournament_draft_picks
  ADD COLUMN IF NOT EXISTS draft_player_id uuid REFERENCES public.tournament_draft_players(id) ON DELETE SET NULL;
ALTER TABLE public.tournament_draft_picks
  ADD COLUMN IF NOT EXISTS is_ghost boolean NOT NULL DEFAULT false;


-- ── 2. schedule_tournament_draft (relaxed + ghost buckets) ────────────────────
-- p_ghost_buckets: exactly the buckets ('A'/'B'/'C') that should each get one
-- ghost. Its length must equal the shortfall (team_count*4 - signup_count).

CREATE OR REPLACE FUNCTION public.schedule_tournament_draft(
  p_tournament_id uuid,
  p_ghost_buckets text[] DEFAULT '{}'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin     boolean;
  v_count        integer;
  v_team_count   integer;
  v_ghosts_need  integer;
  v_draft_id     uuid;
  v_rec          record;
  v_team_id      uuid;
  v_offset       integer;
  v_bucket       text;
  v_real_size    integer;
  v_has_ghost    boolean;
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

  -- A draft owns the roster for this tournament. Clear any pre-existing
  -- teams/players (e.g. a roster auto-built from signups, or leftovers from a
  -- partial prior setup) so the captain inserts below can't collide with the
  -- tournament_players (tournament_id, player_id) unique constraint. Roster
  -- rows go first (they FK to tournament_teams).
  DELETE FROM public.tournament_players WHERE tournament_id = p_tournament_id;
  DELETE FROM public.tournament_teams   WHERE tournament_id = p_tournament_id;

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

  -- Round the team count UP; the shortfall is filled with ghosts.
  v_team_count  := CEIL(v_count::numeric / 4)::integer;
  v_ghosts_need := v_team_count * 4 - v_count;

  -- Validate the ghost bucket selection matches the shortfall.
  IF COALESCE(array_length(p_ghost_buckets, 1), 0) <> v_ghosts_need THEN
    RAISE EXCEPTION 'This field needs exactly % ghost bucket(s); got %',
      v_ghosts_need, COALESCE(array_length(p_ghost_buckets, 1), 0);
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_ghost_buckets) b WHERE b NOT IN ('A','B','C')) THEN
    RAISE EXCEPTION 'Ghost buckets must be A, B, or C';
  END IF;
  IF (SELECT COUNT(DISTINCT b) FROM unnest(p_ghost_buckets) b) <> COALESCE(array_length(p_ghost_buckets,1),0) THEN
    RAISE EXCEPTION 'Only one ghost per bucket';
  END IF;

  INSERT INTO public.tournament_drafts (tournament_id, team_count, status)
  VALUES (p_tournament_id, v_team_count, 'setup')
  RETURNING id INTO v_draft_id;

  -- Captains = lowest v_team_count by index.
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

  -- Remaining players into A/B/C. A ghost bucket holds one fewer real player
  -- (a ghost slot fills the gap). Tiered by index: A lowest, then B, then C.
  v_offset := v_team_count;  -- ranks 1..team_count are captains
  FOREACH v_bucket IN ARRAY ARRAY['A','B','C'] LOOP
    v_has_ghost := v_bucket = ANY(p_ghost_buckets);
    v_real_size := v_team_count - (CASE WHEN v_has_ghost THEN 1 ELSE 0 END);

    FOR v_rec IN SELECT player_id, idx, rnk FROM _pool
                  WHERE rnk > v_offset AND rnk <= v_offset + v_real_size
                  ORDER BY rnk
    LOOP
      INSERT INTO public.tournament_draft_players (draft_id, player_id, bucket, player_index)
      VALUES (v_draft_id, v_rec.player_id, v_bucket, v_rec.idx);
    END LOOP;
    v_offset := v_offset + v_real_size;

    IF v_has_ghost THEN
      INSERT INTO public.tournament_draft_players (draft_id, player_id, bucket, is_ghost)
      VALUES (v_draft_id, NULL, v_bucket, true);
    END IF;
  END LOOP;

  PERFORM public._regen_tournament_draft_picks(v_draft_id);

  RETURN jsonb_build_object('success', true, 'draft_id', v_draft_id,
                            'team_count', v_team_count, 'ghosts', v_ghosts_need, 'status', 'setup');
END;
$$;

GRANT EXECUTE ON FUNCTION public.schedule_tournament_draft(uuid, text[]) TO authenticated;


-- ── 3. set_tournament_draft_ghost: designate the ghost's real player ──────────
-- Works before OR after the ghost is drafted. If already drafted, links the
-- designated player's score to the drafting team immediately.

CREATE OR REPLACE FUNCTION public.set_tournament_draft_ghost(
  p_draft_player_id uuid,   -- the ghost pool row
  p_ghost_player_id uuid    -- the real player whose score the ghost uses (NULL clears)
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin   boolean;
  v_pool       record;
  v_tournament uuid;
  v_team_id    uuid;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN RAISE EXCEPTION 'Admin access required'; END IF;

  SELECT * INTO v_pool FROM public.tournament_draft_players WHERE id = p_draft_player_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ghost slot not found'; END IF;
  IF NOT v_pool.is_ghost THEN RAISE EXCEPTION 'That draft slot is not a ghost'; END IF;

  SELECT tournament_id INTO v_tournament FROM public.tournament_drafts WHERE id = v_pool.draft_id;

  -- Clear any prior linkage for this ghost's team (if re-designating).
  SELECT team_id INTO v_team_id
    FROM public.tournament_draft_picks
   WHERE draft_id = v_pool.draft_id AND draft_player_id = v_pool.id;

  IF v_pool.ghost_player_id IS NOT NULL AND v_team_id IS NOT NULL THEN
    UPDATE public.tournament_players
       SET ghost_for_team_id = NULL
     WHERE tournament_id = v_tournament AND player_id = v_pool.ghost_player_id
       AND ghost_for_team_id = v_team_id;
  END IF;

  UPDATE public.tournament_draft_players SET ghost_player_id = p_ghost_player_id WHERE id = p_draft_player_id;

  -- If already drafted and a real player is designated, link the score now.
  IF p_ghost_player_id IS NOT NULL AND v_team_id IS NOT NULL THEN
    UPDATE public.tournament_players
       SET ghost_for_team_id = v_team_id
     WHERE tournament_id = v_tournament AND player_id = p_ghost_player_id;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_tournament_draft_ghost(uuid, uuid) TO authenticated;
