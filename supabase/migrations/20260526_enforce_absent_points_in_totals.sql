-- Enforce absent points rule inside update_player_match_totals.
--
-- Bug: When a player was marked absent and then the present player entered
-- scores and confirmed, the client-computed points (0/0 since the absent
-- player has no scores) overwrote the 8 points previously locked in by
-- mark_player_absent.
--
-- Fix: Inside update_player_match_totals, if either side is flagged absent,
-- ignore the incoming p_points / p_opponent_points and enforce:
--   • player_absent only    → points=0, opponent_points=8
--   • opponent_absent only  → points=8, opponent_points=0
--   • both absent           → points=0, opponent_points=0
-- Also zero out gross/net for the absent side so the scorecard doesn't show
-- a phantom net = -handicap.

CREATE OR REPLACE FUNCTION public.update_player_match_totals(
  p_player_match_id       uuid,
  p_gross_score           integer,
  p_net_score             integer,
  p_opponent_gross_score  integer,
  p_opponent_net_score    integer,
  p_points                numeric,
  p_opponent_points       numeric,
  p_player_absent         boolean DEFAULT false,
  p_opponent_absent       boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_player_id uuid;
  v_row_player_id    uuid;
  v_row_opponent_id  uuid;
  v_match_id         uuid;
  v_is_admin         boolean := false;
  v_existing_player_absent   boolean;
  v_existing_opponent_absent boolean;
  v_effective_player_absent   boolean;
  v_effective_opponent_absent boolean;
  v_final_player_points   numeric;
  v_final_opponent_points numeric;
  v_final_player_gross    integer;
  v_final_player_net      integer;
  v_final_opponent_gross  integer;
  v_final_opponent_net    integer;
BEGIN
  SELECT player_id INTO v_caller_player_id
  FROM public.player_auth_mappings
  WHERE auth_user_id = auth.uid()
  LIMIT 1;

  IF v_caller_player_id IS NOT NULL THEN
    SELECT public.is_admin(v_caller_player_id) INTO v_is_admin;
  END IF;

  -- Fetch existing absent flags so we honor them even if the caller forgot
  -- to pass them (e.g. confirm flow built with stale playerMatch data).
  SELECT player_id, opponent_id, match_id, player_absent, opponent_absent
  INTO v_row_player_id, v_row_opponent_id, v_match_id,
       v_existing_player_absent, v_existing_opponent_absent
  FROM public.player_matches
  WHERE id = p_player_match_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'player_match not found');
  END IF;

  IF NOT v_is_admin THEN
    IF v_caller_player_id IS NULL
       OR (v_caller_player_id <> v_row_player_id
           AND v_caller_player_id <> v_row_opponent_id) THEN
      RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
    END IF;
    p_opponent_absent := false;
  END IF;

  -- Effective absent state is OR of caller-supplied and DB-existing.
  -- This guarantees absent points stay locked even when the confirm flow
  -- passes stale (false, false) absent flags.
  v_effective_player_absent   := COALESCE(p_player_absent, false)
                                 OR COALESCE(v_existing_player_absent, false);
  v_effective_opponent_absent := COALESCE(p_opponent_absent, false)
                                 OR COALESCE(v_existing_opponent_absent, false);

  -- Compute final points + scores, enforcing the absent rule.
  IF v_effective_player_absent AND v_effective_opponent_absent THEN
    v_final_player_points   := 0;
    v_final_opponent_points := 0;
    v_final_player_gross    := 0;
    v_final_player_net      := 0;
    v_final_opponent_gross  := 0;
    v_final_opponent_net    := 0;
  ELSIF v_effective_player_absent THEN
    v_final_player_points   := 0;
    v_final_opponent_points := 8;
    v_final_player_gross    := 0;
    v_final_player_net      := 0;
    v_final_opponent_gross  := p_opponent_gross_score;
    v_final_opponent_net    := p_opponent_net_score;
  ELSIF v_effective_opponent_absent THEN
    v_final_player_points   := 8;
    v_final_opponent_points := 0;
    v_final_player_gross    := p_gross_score;
    v_final_player_net      := p_net_score;
    v_final_opponent_gross  := 0;
    v_final_opponent_net    := 0;
  ELSE
    v_final_player_points   := p_points;
    v_final_opponent_points := p_opponent_points;
    v_final_player_gross    := p_gross_score;
    v_final_player_net      := p_net_score;
    v_final_opponent_gross  := p_opponent_gross_score;
    v_final_opponent_net    := p_opponent_net_score;
  END IF;

  UPDATE public.player_matches
  SET
    gross_score           = v_final_player_gross,
    net_score             = v_final_player_net,
    opponent_gross_score  = v_final_opponent_gross,
    opponent_net_score    = v_final_opponent_net,
    points                = v_final_player_points,
    opponent_points       = v_final_opponent_points,
    player_absent         = v_effective_player_absent,
    opponent_absent       = v_effective_opponent_absent,
    status                = 'completed',
    updated_at            = now()
  WHERE id = p_player_match_id;

  PERFORM public.update_adjusted_gross_scores(p_player_match_id);

  UPDATE public.matches
  SET status = 'completed', updated_at = now()
  WHERE id = v_match_id
    AND NOT EXISTS (
      SELECT 1 FROM public.player_matches
      WHERE match_id = v_match_id
        AND (status IS NULL OR status <> 'completed')
    );

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_player_match_totals(uuid, integer, integer, integer, integer, numeric, numeric, boolean, boolean) TO authenticated;

-- ---------------------------------------------------------------------------
-- Backfill: fix existing rows where absent flag is set but points are wrong.
-- ---------------------------------------------------------------------------
UPDATE public.player_matches
SET
  points          = 0,
  opponent_points = 8,
  gross_score     = 0,
  net_score       = 0,
  updated_at      = now()
WHERE player_absent = true
  AND opponent_absent = false
  AND (points <> 0 OR opponent_points <> 8);

UPDATE public.player_matches
SET
  points          = 8,
  opponent_points = 0,
  opponent_gross_score = 0,
  opponent_net_score   = 0,
  updated_at      = now()
WHERE opponent_absent = true
  AND player_absent = false
  AND (points <> 8 OR opponent_points <> 0);
